/** "1 person", "5 people", "1 game", "3 games". */
export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
