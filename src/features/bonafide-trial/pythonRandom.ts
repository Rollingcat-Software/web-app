/**
 * Python's `random.Random` for one purpose: reproduce, bit for bit, the seeded
 * `shuffle` the bench's `bonafide/schedule.py` uses, so a participant's browser
 * session and the paper's Python tool issue the very same challenge order.
 *
 * Only what `schedule.py` calls is ported: `Random(int)` seeding
 * (`init_by_array` over the 32-bit words of the integer), `getrandbits(k <= 32)`,
 * `_randbelow` (rejection on bit length) and `shuffle` (Fisher-Yates from the
 * end). CPython 3.11 and 3.12 behave alike for these.
 */

const N = 624
const M = 397
const MATRIX_A = 0x9908b0df
const UPPER_MASK = 0x80000000
const LOWER_MASK = 0x7fffffff

export class PythonRandom {
    private readonly mt = new Uint32Array(N)
    private index = N + 1

    constructor(seed: bigint) {
        this.seedFromInt(seed)
    }

    private initGenrand(s: number): void {
        const mt = this.mt
        mt[0] = s >>> 0
        for (let i = 1; i < N; i++) {
            const prev = mt[i - 1] ^ (mt[i - 1] >>> 30)
            mt[i] = (Math.imul(1812433253, prev) + i) >>> 0
        }
        this.index = N
    }

    /** CPython `random.seed(int)`: the absolute value as little-endian 32-bit words. */
    private seedFromInt(seed: bigint): void {
        let n = seed < 0n ? -seed : seed
        const key: number[] = []
        do {
            key.push(Number(n & 0xffffffffn))
            n >>= 32n
        } while (n > 0n)
        this.initByArray(key)
    }

    private initByArray(key: number[]): void {
        this.initGenrand(19650218)
        const mt = this.mt
        let i = 1
        let j = 0
        for (let k = Math.max(N, key.length); k > 0; k--) {
            const prev = mt[i - 1] ^ (mt[i - 1] >>> 30)
            mt[i] = ((mt[i] ^ Math.imul(prev, 1664525)) + key[j] + j) >>> 0
            i++
            j++
            if (i >= N) {
                mt[0] = mt[N - 1]
                i = 1
            }
            if (j >= key.length) j = 0
        }
        for (let k = N - 1; k > 0; k--) {
            const prev = mt[i - 1] ^ (mt[i - 1] >>> 30)
            mt[i] = ((mt[i] ^ Math.imul(prev, 1566083941)) - i) >>> 0
            i++
            if (i >= N) {
                mt[0] = mt[N - 1]
                i = 1
            }
        }
        mt[0] = 0x80000000
        this.index = N
    }

    private genrandUint32(): number {
        const mt = this.mt
        if (this.index >= N) {
            let kk = 0
            let y: number
            for (; kk < N - M; kk++) {
                y = (mt[kk] & UPPER_MASK) | (mt[kk + 1] & LOWER_MASK)
                mt[kk] = mt[kk + M] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0)
            }
            for (; kk < N - 1; kk++) {
                y = (mt[kk] & UPPER_MASK) | (mt[kk + 1] & LOWER_MASK)
                mt[kk] = mt[kk + (M - N)] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0)
            }
            y = (mt[N - 1] & UPPER_MASK) | (mt[0] & LOWER_MASK)
            mt[N - 1] = mt[M - 1] ^ (y >>> 1) ^ (y & 1 ? MATRIX_A : 0)
            this.index = 0
        }
        let y = mt[this.index++]
        y ^= y >>> 11
        y ^= (y << 7) & 0x9d2c5680
        y ^= (y << 15) & 0xefc60000
        y ^= y >>> 18
        return y >>> 0
    }

    /** `getrandbits(k)` for 1 <= k <= 32. */
    getrandbits(k: number): number {
        if (k < 1 || k > 32) throw new RangeError('getrandbits is ported for 1..32 bits')
        return this.genrandUint32() >>> (32 - k)
    }

    /** `_randbelow(n)`: uniform in [0, n) by rejection on `n.bit_length()` bits. */
    randbelow(n: number): number {
        if (!(n > 0)) throw new RangeError('randbelow needs n > 0')
        const k = 32 - Math.clz32(n)
        let r = this.getrandbits(k)
        while (r >= n) r = this.getrandbits(k)
        return r
    }

    /** `shuffle(x)`: Fisher-Yates from the end, in place. */
    shuffle<T>(items: T[]): void {
        for (let i = items.length - 1; i > 0; i--) {
            const j = this.randbelow(i + 1)
            const tmp = items[i]
            items[i] = items[j]
            items[j] = tmp
        }
    }
}
