const { expect } = require("chai");
const { ethers } = require("hardhat");
const ref = (s) => ethers.id(s);
describe("MadForBounceTickets", () => {
  let c, admin, minter, scanner, alice, bob;
  beforeEach(async () => {
    [admin, minter, scanner, alice, bob] = await ethers.getSigners();
    const F = await ethers.getContractFactory("MadForBounceTickets");
    c = await F.deploy(admin.address, minter.address, scanner.address, "https://madforbounce.xyz/api/nft/");
  });
  it("mint par le minter seulement, 1 NFT par référence", async () => {
    await expect(c.connect(alice).mint(alice.address, 0, ref("A"))).to.be.reverted;
    await c.connect(minter).mint(alice.address, 0, ref("A"));
    expect(await c.ownerOf(1)).to.equal(alice.address);
    await expect(c.connect(minter).mint(alice.address, 0, ref("A"))).to.be.revertedWithCustomError(c, "ReferenceAlreadyMinted");
  });
  it("Pass Salon limité à 100", async () => {
    for (let i = 0; i < 100; i++) await c.connect(minter).mint(alice.address, 3, ref("S" + i));
    await expect(c.connect(minter).mint(alice.address, 3, ref("S100"))).to.be.revertedWithCustomError(c, "TierSoldOut");
    await c.connect(minter).mint(alice.address, 2, ref("V1")); // les autres catégories restent ouvertes
  });
  it("catégorie invalide refusée", async () => {
    await expect(c.connect(minter).mint(alice.address, 4, ref("X"))).to.be.revertedWithCustomError(c, "InvalidTier");
  });
  it("transfert bloqué", async () => {
    await c.connect(minter).mint(alice.address, 0, ref("A"));
    await expect(c.connect(alice).transferFrom(alice.address, bob.address, 1)).to.be.revertedWithCustomError(c, "NonTransferable");
    await expect(c.connect(alice)["safeTransferFrom(address,address,uint256)"](alice.address, bob.address, 1)).to.be.revertedWithCustomError(c, "NonTransferable");
  });
  it("validation à l'entrée une seule fois, par le scanner", async () => {
    await c.connect(minter).mint(alice.address, 1, ref("A"));
    await expect(c.connect(alice).use(1)).to.be.reverted;
    await c.connect(scanner).use(1);
    const info = await c.ticketInfo(1);
    expect(info.used).to.equal(true);
    await expect(c.connect(scanner).use(1)).to.be.revertedWithCustomError(c, "AlreadyUsed");
    await expect(c.connect(scanner).use(99)).to.be.revertedWithCustomError(c, "UnknownTicket");
  });
  it("révocation libère la place et la référence", async () => {
    await c.connect(minter).mint(alice.address, 3, ref("A"));
    await expect(c.connect(minter).revoke(1)).to.be.reverted;
    await c.connect(admin).revoke(1);
    expect(await c.tierMinted(3)).to.equal(0);
    await c.connect(minter).mint(bob.address, 3, ref("A"));
  });
  it("tokenURI", async () => {
    await c.connect(minter).mint(alice.address, 0, ref("A"));
    expect(await c.tokenURI(1)).to.equal("https://madforbounce.xyz/api/nft/1");
  });
});
