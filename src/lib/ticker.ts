/** Đồng hồ chạy trong Web Worker để tab bị ẩn không làm chậm ván chơi của cả phòng. */
export function startTicker(ms: number, fn: () => void): () => void {
  const url = URL.createObjectURL(
    new Blob([`setInterval(() => postMessage(0), ${ms})`], { type: 'text/javascript' }),
  )
  const worker = new Worker(url)
  worker.onmessage = fn
  return () => {
    worker.terminate()
    URL.revokeObjectURL(url)
  }
}
