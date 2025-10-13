import { describe, it, expect, beforeEach } from "vitest";
import { stringUtf8CV, uintCV } from "@stacks/transactions";

const ERR_NOT_AUTHORIZED = 100;
const ERR_INVALID_DESCRIPTION = 101;
const ERR_INVALID_COMPLAINT_ID = 102;
const ERR_INVALID_VOTING_PERIOD = 103;
const ERR_INVALID_QUORUM = 104;
const ERR_PROPOSAL_ALREADY_EXISTS = 105;
const ERR_PROPOSAL_NOT_FOUND = 106;
const ERR_INVALID_PROPOSAL_TYPE = 109;
const ERR_INVALID_THRESOLD = 110;
const ERR_MAX_PROPOSALS_EXCEEDED = 111;
const ERR_INVALID_UPDATE_PARAM = 112;
const ERR_PROPOSAL_ENDED = 300;
const ERR_ALREADY_VOTED = 301;
const ERR_PROPOSAL_NOT_EXECUTABLE = 302;
const ERR_INSUFFICIENT_QUORUM = 303;
const ERR_QUORUM_NOT_VERIFIED = 108;
const ERR_INVALID_VOTE_AMOUNT = 114;

interface Proposal {
  creator: string;
  description: string;
  complaintId: number;
  votesFor: number;
  votesAgainst: number;
  endBlock: number;
  executed: boolean;
  proposalType: string;
  threshold: number;
  timestamp: number;
  status: boolean;
}

interface ProposalUpdate {
  updateDescription: string;
  updateThreshold: number;
  updateTimestamp: number;
  updater: string;
}

interface Vote {
  votedFor: boolean;
  amount: number;
}

interface Result<T> {
  ok: boolean;
  value: T;
}

class DaoGovernanceMock {
  state: {
    nextProposalId: number;
    maxProposals: number;
    proposalFee: number;
    authorityContract: string | null;
    votingPeriod: number;
    quorumThreshold: number;
    proposals: Map<number, Proposal>;
    proposalUpdates: Map<number, ProposalUpdate>;
    proposalsByDescription: Map<string, number>;
    votes: Map<string, Vote>;
  } = {
    nextProposalId: 1,
    maxProposals: 1000,
    proposalFee: 1000,
    authorityContract: null,
    votingPeriod: 144,
    quorumThreshold: 50,
    proposals: new Map(),
    proposalUpdates: new Map(),
    proposalsByDescription: new Map(),
    votes: new Map(),
  };
  blockHeight: number = 0;
  caller: string = "ST1TEST";
  authorities: Set<string> = new Set(["ST1TEST"]);
  tokenTransfers: Array<{ amount: number; from: string; to: string | null }> = [];

  constructor() {
    this.reset();
  }

  reset() {
    this.state = {
      nextProposalId: 1,
      maxProposals: 1000,
      proposalFee: 1000,
      authorityContract: null,
      votingPeriod: 144,
      quorumThreshold: 50,
      proposals: new Map(),
      proposalUpdates: new Map(),
      proposalsByDescription: new Map(),
      votes: new Map(),
    };
    this.blockHeight = 0;
    this.caller = "ST1TEST";
    this.authorities = new Set(["ST1TEST"]);
    this.tokenTransfers = [];
  }

  setAuthorityContract(contractPrincipal: string): Result<boolean> {
    if (contractPrincipal === "SP000000000000000000002Q6VF78") {
      return { ok: false, value: false };
    }
    if (this.state.authorityContract !== null) {
      return { ok: false, value: false };
    }
    this.state.authorityContract = contractPrincipal;
    return { ok: true, value: true };
  }

  setProposalFee(newFee: number): Result<boolean> {
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.proposalFee = newFee;
    return { ok: true, value: true };
  }

  setVotingPeriod(newPeriod: number): Result<boolean> {
    if (newPeriod <= 0) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.votingPeriod = newPeriod;
    return { ok: true, value: true };
  }

  setQuorumThreshold(newQuorum: number): Result<boolean> {
    if (newQuorum <= 0 || newQuorum > 100) return { ok: false, value: false };
    if (!this.state.authorityContract) return { ok: false, value: false };
    this.state.quorumThreshold = newQuorum;
    return { ok: true, value: true };
  }

  createProposal(
    description: string,
    complaintId: number,
    proposalType: string,
    threshold: number
  ): Result<number> {
    if (this.state.nextProposalId >= this.state.maxProposals) return { ok: false, value: ERR_MAX_PROPOSALS_EXCEEDED };
    if (!description || description.length > 1024) return { ok: false, value: ERR_INVALID_DESCRIPTION };
    if (complaintId <= 0) return { ok: false, value: ERR_INVALID_COMPLAINT_ID };
    if (!["policy", "upgrade", "funding"].includes(proposalType)) return { ok: false, value: ERR_INVALID_PROPOSAL_TYPE };
    if (threshold <= 0) return { ok: false, value: ERR_INVALID_THRESOLD };
    if (this.state.proposalsByDescription.has(description)) return { ok: false, value: ERR_PROPOSAL_ALREADY_EXISTS };
    if (!this.state.authorityContract) return { ok: false, value: ERR_QUORUM_NOT_VERIFIED };

    this.tokenTransfers.push({ amount: this.state.proposalFee, from: this.caller, to: this.state.authorityContract });

    const id = this.state.nextProposalId;
    const endBlock = this.blockHeight + this.state.votingPeriod;
    const proposal: Proposal = {
      creator: this.caller,
      description,
      complaintId,
      votesFor: 0,
      votesAgainst: 0,
      endBlock,
      executed: false,
      proposalType,
      threshold,
      timestamp: this.blockHeight,
      status: true,
    };
    this.state.proposals.set(id, proposal);
    this.state.proposalsByDescription.set(description, id);
    this.state.nextProposalId++;
    return { ok: true, value: id };
  }

  getProposal(id: number): Proposal | null {
    return this.state.proposals.get(id) || null;
  }

  vote(proposalId: number, voteFor: boolean, amount: number): Result<boolean> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: false };
    if (this.blockHeight >= proposal.endBlock) return { ok: false, value: false };
    const voteKey = `${proposalId}-${this.caller}`;
    if (this.state.votes.has(voteKey)) return { ok: false, value: false };
    if (amount <= 0) return { ok: false, value: false };

    if (voteFor) {
      proposal.votesFor += amount;
    } else {
      proposal.votesAgainst += amount;
    }
    this.state.proposals.set(proposalId, proposal);
    this.state.votes.set(voteKey, { votedFor: voteFor, amount });
    return { ok: true, value: true };
  }

  executeProposal(proposalId: number): Result<boolean> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: false };
    if (this.blockHeight <= proposal.endBlock) return { ok: false, value: false };
    if (proposal.executed) return { ok: false, value: false };
    if (proposal.votesFor <= proposal.votesAgainst) return { ok: false, value: false };
    const totalVotes = proposal.votesFor + proposal.votesAgainst;
    const quorum = (totalVotes * 100) / proposal.threshold;
    if (quorum < this.state.quorumThreshold) return { ok: false, value: false };

    proposal.executed = true;
    this.state.proposals.set(proposalId, proposal);
    return { ok: true, value: true };
  }

  updateProposal(id: number, updateDescription: string, updateThreshold: number): Result<boolean> {
    const proposal = this.state.proposals.get(id);
    if (!proposal) return { ok: false, value: false };
    if (proposal.creator !== this.caller) return { ok: false, value: false };
    if (!updateDescription || updateDescription.length > 1024) return { ok: false, value: false };
    if (updateThreshold <= 0) return { ok: false, value: false };
    if (this.state.proposalsByDescription.has(updateDescription) && this.state.proposalsByDescription.get(updateDescription) !== id) {
      return { ok: false, value: false };
    }
    if (this.blockHeight >= proposal.endBlock) return { ok: false, value: false };

    const updated: Proposal = {
      ...proposal,
      description: updateDescription,
      threshold: updateThreshold,
      timestamp: this.blockHeight,
    };
    this.state.proposals.set(id, updated);
    this.state.proposalsByDescription.delete(proposal.description);
    this.state.proposalsByDescription.set(updateDescription, id);
    this.state.proposalUpdates.set(id, {
      updateDescription,
      updateThreshold,
      updateTimestamp: this.blockHeight,
      updater: this.caller,
    });
    return { ok: true, value: true };
  }

  cancelProposal(id: number): Result<boolean> {
    const proposal = this.state.proposals.get(id);
    if (!proposal) return { ok: false, value: false };
    if (proposal.creator !== this.caller) return { ok: false, value: false };
    if (this.blockHeight >= proposal.endBlock) return { ok: false, value: false };
    if (proposal.executed) return { ok: false, value: false };

    proposal.status = false;
    this.state.proposals.set(id, proposal);
    return { ok: true, value: true };
  }

  getProposalCount(): Result<number> {
    return { ok: true, value: this.state.nextProposalId };
  }

  checkProposalExistence(description: string): Result<boolean> {
    return { ok: true, value: this.state.proposalsByDescription.has(description) };
  }

  getTotalVotes(proposalId: number): Result<number> {
    const proposal = this.state.proposals.get(proposalId);
    if (!proposal) return { ok: false, value: 0 };
    return { ok: true, value: proposal.votesFor + proposal.votesAgainst };
  }
}

describe("DaoGovernance", () => {
  let contract: DaoGovernanceMock;

  beforeEach(() => {
    contract = new DaoGovernanceMock();
    contract.reset();
  });

  it("creates a proposal successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.createProposal(
      "Improve returns",
      1,
      "policy",
      100
    );
    expect(result.ok).toBe(true);
    expect(result.value).toBe(1);

    const proposal = contract.getProposal(1);
    expect(proposal?.description).toBe("Improve returns");
    expect(proposal?.complaintId).toBe(1);
    expect(proposal?.proposalType).toBe("policy");
    expect(proposal?.threshold).toBe(100);
    expect(contract.tokenTransfers).toEqual([{ amount: 1000, from: "ST1TEST", to: "ST2TEST" }]);
  });

  it("rejects duplicate proposal descriptions", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Improve returns",
      1,
      "policy",
      100
    );
    const result = contract.createProposal(
      "Improve returns",
      2,
      "upgrade",
      200
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_PROPOSAL_ALREADY_EXISTS);
  });

  it("rejects proposal creation without authority contract", () => {
    const result = contract.createProposal(
      "NoAuth",
      1,
      "policy",
      100
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_QUORUM_NOT_VERIFIED);
  });

  it("rejects invalid description", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.createProposal(
      "",
      1,
      "policy",
      100
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_INVALID_DESCRIPTION);
  });

  it("votes on a proposal successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    const result = contract.vote(1, true, 50);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(1);
    expect(proposal?.votesFor).toBe(50);
  });

  it("rejects vote on ended proposal", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    contract.blockHeight = 145;
    const result = contract.vote(1, true, 50);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("rejects double voting", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    contract.vote(1, true, 50);
    const result = contract.vote(1, false, 30);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("executes a proposal successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    contract.vote(1, true, 60);
    contract.blockHeight = 145;
    const result = contract.executeProposal(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(1);
    expect(proposal?.executed).toBe(true);
  });

  it("rejects execution without quorum", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    contract.vote(1, true, 40);
    contract.blockHeight = 145;
    const result = contract.executeProposal(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("updates a proposal successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Old Proposal",
      1,
      "policy",
      100
    );
    const result = contract.updateProposal(1, "New Proposal", 150);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(1);
    expect(proposal?.description).toBe("New Proposal");
    expect(proposal?.threshold).toBe(150);
  });

  it("rejects update by non-creator", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    contract.caller = "ST3FAKE";
    const result = contract.updateProposal(1, "New Proposal", 150);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("cancels a proposal successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    const result = contract.cancelProposal(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const proposal = contract.getProposal(1);
    expect(proposal?.status).toBe(false);
  });

  it("rejects cancel on ended proposal", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    contract.blockHeight = 145;
    const result = contract.cancelProposal(1);
    expect(result.ok).toBe(false);
    expect(result.value).toBe(false);
  });

  it("sets proposal fee successfully", () => {
    contract.setAuthorityContract("ST2TEST");
    const result = contract.setProposalFee(2000);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.proposalFee).toBe(2000);
  });

  it("returns correct proposal count", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Proposal1",
      1,
      "policy",
      100
    );
    contract.createProposal(
      "Proposal2",
      2,
      "upgrade",
      200
    );
    const result = contract.getProposalCount();
    expect(result.ok).toBe(true);
    expect(result.value).toBe(3);
  });

  it("checks proposal existence correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    const result = contract.checkProposalExistence("Test Proposal");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    const result2 = contract.checkProposalExistence("NonExistent");
    expect(result2.ok).toBe(true);
    expect(result2.value).toBe(false);
  });

  it("gets total votes correctly", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.createProposal(
      "Test Proposal",
      1,
      "policy",
      100
    );
    contract.vote(1, true, 50);
    contract.caller = "ST2TEST";
    contract.vote(1, false, 30);
    const result = contract.getTotalVotes(1);
    expect(result.ok).toBe(true);
    expect(result.value).toBe(80);
  });

  it("parses proposal parameters with Clarity types", () => {
    const desc = stringUtf8CV("Test Proposal");
    const cid = uintCV(1);
    expect(desc.value).toBe("Test Proposal");
    expect(cid.value).toEqual(BigInt(1));
  });

  it("rejects proposal creation with max proposals exceeded", () => {
    contract.setAuthorityContract("ST2TEST");
    contract.state.maxProposals = 1;
    contract.createProposal(
      "Proposal1",
      1,
      "policy",
      100
    );
    const result = contract.createProposal(
      "Proposal2",
      2,
      "upgrade",
      200
    );
    expect(result.ok).toBe(false);
    expect(result.value).toBe(ERR_MAX_PROPOSALS_EXCEEDED);
  });

  it("sets authority contract successfully", () => {
    const result = contract.setAuthorityContract("ST2TEST");
    expect(result.ok).toBe(true);
    expect(result.value).toBe(true);
    expect(contract.state.authorityContract).toBe("ST2TEST");
  });
});