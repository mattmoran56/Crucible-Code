/** `prev` when both hold the same data, so polling the same answer re-renders nothing. */
export function keepIfEqual<T>(prev: T, next: T): T {
  return JSON.stringify(prev) === JSON.stringify(next) ? prev : next
}
