/** Encode text as 8-bit ASCII. Each character is a column; row 0 is the highest bit. */
export function encode(text: string): boolean[][] {
  return [...text.toUpperCase()].map((char) => {
    const code = char.charCodeAt(0);
    if (code > 127) throw new Error(`Punched cards hold ASCII only, got "${char}"`);
    return Array.from({ length: 8 }, (_, row) => ((code >> (7 - row)) & 1) === 1);
  });
}

export function decode(columns: boolean[][]): string {
  return columns
    .map((bits) => String.fromCharCode(bits.reduce((n, bit) => (n << 1) | Number(bit), 0)))
    .join('');
}
