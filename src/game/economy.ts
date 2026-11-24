// 進行と経済の定数(初期案。プレイテストで調整する)。進行ロジックは T15 で作る。
export const PRICES = { battery: 10, resistor: 5, switch: 20, spdt: 20, capacitor: 30, diode: 40 } as const;
export const REWARD_FIRST_CLEAR = 20;
export const REWARD_PER_STAR = 5; // 新しく取った星 1 つごと(クリアの星も含む)
export const INITIAL_INVENTORY = { battery: 1, resistor: 2 } as const;
export const SELL_RATE = 1.0; // 買値と同額で売り戻せる
