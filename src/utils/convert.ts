/**
 * AV号 ↔ BV号 互转
 * 算法参考自 bilibili-API-collect
 */

const XOR_CODE = 23442827791579n;
const MASK_CODE = 2251799813685247n;
const MAX_AID = 1n << 51n;
const ALPHABET = 'FcwAPNKTMug3GV5Lj7EJnHpWsx4tb8haYeviqBz6rkCy12mUSDQX9RdoZf';
const BASE = 58n;
const BV_LEN = 12;

// Build reverse lookup table
const charToIndex: Record<string, number> = {};
for (let i = 0; i < ALPHABET.length; i++) {
  charToIndex[ALPHABET[i]] = i;
}

export function av2bv(aid: number): string {
  const bv = 'BV1000000000'.split('');
  let bvIndex = BV_LEN - 1;
  let tmp = (MAX_AID | BigInt(aid)) ^ XOR_CODE;
  while (tmp !== 0n) {
    const idx = Number(tmp % BASE);
    bv[bvIndex] = ALPHABET[idx];
    tmp = tmp / BASE;
    bvIndex--;
  }
  // Swap: 交换位置3↔9, 4↔7
  [bv[3], bv[9]] = [bv[9], bv[3]];
  [bv[4], bv[7]] = [bv[7], bv[4]];
  return bv.join('');
}

export function bv2av(bvid: string): number {
  const bv = bvid.split('');
  // Swap back: 交换位置3↔9, 4↔7
  [bv[3], bv[9]] = [bv[9], bv[3]];
  [bv[4], bv[7]] = [bv[7], bv[4]];
  let tmp = 0n;
  for (let i = 3; i < BV_LEN; i++) {
    const idx = charToIndex[bv[i]];
    if (idx === undefined) throw new Error(`无效的BV号: ${bvid}`);
    tmp = tmp * BASE + BigInt(idx);
  }
  const avNum = Number((tmp & MASK_CODE) ^ XOR_CODE);
  return avNum;
}
