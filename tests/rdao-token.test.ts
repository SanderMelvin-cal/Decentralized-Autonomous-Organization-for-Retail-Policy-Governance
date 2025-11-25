import { describe, it, expect, beforeEach } from "vitest";
import { Cl } from "@stacks/transactions";

type ClarityValue = any;

interface ContractState {
  balances: Map<string, bigint>;
  totalSupply: bigint;
  owner: string;
  paused: boolean;
  minters: Set<string>;
  blacklist: Set<string>;
  totalMinted: bigint;
}

class RDAOTokenMock {
  state: ContractState;
  caller: string;

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      balances: new Map(),
      totalSupply: 0n,
      owner: "owner",
      paused: false,
      minters: new Set(),
      blacklist: new Set(),
      totalMinted: 0n,
    };
    this.caller = "owner";
  }

  private assertOwner() {
    if (this.caller !== this.state.owner) throw new Error("100");
  }

  private assertNotPaused() {
    if (this.state.paused) throw new Error("103");
  }

  private assertNotBlacklisted(addr: string) {
    if (this.state.blacklist.has(addr)) throw new Error("100");
  }

  getBalance(account: string): bigint {
    return this.state.balances.get(account) || 0n;
  }

  getTotalSupply(): bigint {
    return this.state.totalSupply;
  }

  transfer(amount: bigint, sender: string, recipient: string): void {
    this.assertNotPaused();
    if (this.caller !== sender) throw new Error("100");
    if (amount <= 0n) throw new Error("106");
    this.assertNotBlacklisted(sender);
    this.assertNotBlacklisted(recipient);
    const senderBal = this.getBalance(sender);
    if (senderBal < amount) throw new Error("105");
    this.state.balances.set(sender, senderBal - amount);
    this.state.balances.set(recipient, this.getBalance(recipient) + amount);
  }

  mint(amount: bigint, recipient: string): void {
    if (this.caller !== this.state.owner && !this.state.minters.has(this.caller))
      throw new Error("100");
    this.assertNotPaused();
    if (amount <= 0n) throw new Error("106");
    this.assertNotBlacklisted(recipient);
    const newMinted = this.state.totalMinted + amount;
    if (newMinted > 1000000000000000n) throw new Error("107");
    this.state.totalMinted = newMinted;
    this.state.totalSupply += amount;
    this.state.balances.set(recipient, this.getBalance(recipient) + amount);
  }

  burn(amount: bigint, sender: string): void {
    if (this.caller !== sender) throw new Error("100");
    if (amount <= 0n) throw new Error("106");
    const bal = this.getBalance(sender);
    if (bal < amount) throw new Error("108");
    this.state.balances.set(sender, bal - amount);
    this.state.totalSupply -= amount;
  }

  setMinterStatus(minter: string, status: boolean): void {
    this.assertOwner();
    if (status) this.state.minters.add(minter);
    else this.state.minters.delete(minter);
  }

  setBlacklistStatus(account: string, status: boolean): void {
    this.assertOwner();
    if (status) this.state.blacklist.add(account);
    else this.state.blacklist.delete(account);
  }

  pause(state: boolean): void {
    this.assertOwner();
    this.state.paused = state;
  }

  transferOwnership(newOwner: string): void {
    this.assertOwner();
    this.state.owner = newOwner;
  }
}

describe("rdao-token.clar", () => {
  let token: RDAOTokenMock;

  beforeEach(() => {
    token = new RDAOTokenMock();
    token.reset();
  });

  it("initial state is correct", () => {
    expect(token.state.owner).toBe("owner");
    expect(token.state.paused).toBe(false);
    expect(token.getTotalSupply()).toBe(0n);
  });

  it("owner can mint tokens", () => {
    token.mint(1000n, "user1");
    expect(token.getBalance("user1")).toBe(1000n);
    expect(token.getTotalSupply()).toBe(1000n);
  });

  it("designated minter can mint", () => {
    token.setMinterStatus("minter1", true);
    token.caller = "minter1";
    token.mint(500n, "user2");
    expect(token.getBalance("user2")).toBe(500n);
  });

  it("non-minter cannot mint", () => {
    token.caller = "random";
    expect(() => token.mint(100n, "user1")).toThrow("100");
  });

  it("transfer works between users", () => {
    token.mint(1000n, "alice");
    token.caller = "alice";
    token.transfer(400n, "alice", "bob");
    expect(token.getBalance("alice")).toBe(600n);
    expect(token.getBalance("bob")).toBe(400n);
  });

  it("transfer fails when paused", () => {
    token.mint(1000n, "alice");
    token.pause(true);
    token.caller = "alice";
    expect(() => token.transfer(100n, "alice", "bob")).toThrow("103");
  });

  it("blacklisted user cannot send or receive", () => {
    token.mint(1000n, "alice");
    token.setBlacklistStatus("alice", true);
    token.caller = "alice";
    expect(() => token.transfer(100n, "alice", "bob")).toThrow("100");
    token.caller = "owner";
    expect(() => token.mint(100n, "alice")).toThrow("100");
  });

  it("burn reduces balance and supply", () => {
    token.mint(1000n, "user1");
    token.caller = "user1";
    token.burn(300n, "user1");
    expect(token.getBalance("user1")).toBe(700n);
    expect(token.getTotalSupply()).toBe(700n);
  });

  it("cannot burn more than balance", () => {
    token.mint(500n, "user1");
    token.caller = "user1";
    expect(() => token.burn(600n, "user1")).toThrow("108");
  });

  it("mint limit enforced", () => {
    token.caller = "owner";
    token.mint(1000000000000000n, "user1");
    expect(() => token.mint(1n, "user1")).toThrow("107");
  });

  it("owner can transfer ownership", () => {
    token.transferOwnership("newowner");
    expect(token.state.owner).toBe("newowner");
  });

  it("old owner loses privileges after transfer", () => {
    token.transferOwnership("newowner");
    token.caller = "owner";
    expect(() => token.pause(true)).toThrow("100");
  });

  it("pause/unpause toggles correctly", () => {
    token.pause(true);
    expect(token.state.paused).toBe(true);
    token.pause(false);
    expect(token.state.paused).toBe(false);
  });
});