/**
 * User inventory type
 */
export type YInventory = {
  /**
   * Event ticket owned
   */
  eTicketOwned: boolean;
  currencies: {
    pokeCoin: number;
    fishCoin: number;
    voteCoin: number;
  };
  /**
   * Research points
   */
  resPoints: number;
  /**
   * Swap tokens
   */
  swapToken: number;
  /**
   * Pokeballs
   */
  pokeballs: {
    pb: number;
    gb: number;
    ub: number;
    db: number;
    mb: number;
    prb: number;
  };
  /**
   * Vote boxes
   */
  boxes: {
    rbox: number;
    srbox: number;
    lbox: number;
    sbox: number;
  };
  catchingItems: {
    rp: number;
    srp: number;
    mrp: number;
    honey: number;
    grazz: number;
    incense: number;
  };
  /**
   * Lootbox count
   */
  lb: number;
  /**
   * Fishing items
   */
  fishingItems: {
    oldRodOwned: boolean;
    goodRodOwned: boolean;
    superRodOwned: boolean;
    pokelure: number;
    mistylure: number;
    seaflute: number;
  };
  /**
   * Fun items for quests
   */
  funItems: {
    candy: number;
    lollipop: number;
    chocolate: number;
    broccoli: number;
    candyCane: number;
    cupcake: number;
    gingerbread: number;
  };
  /**
   * Egg-related items
   */
  eggItems: {
    egg: number;
    /**
     * Normal incubators
     */
    nIncu: number;
    /**
     * Super incubators
     */
    sIncu: number;
  };
};
