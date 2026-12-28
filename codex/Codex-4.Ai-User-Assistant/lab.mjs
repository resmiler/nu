import { parentPort, workerData } from 'node:worker_threads'
import { DatabaseSync } from 'node:sqlite'
const db = new DatabaseSync(':memory:')
for (let [name, rows, cols] of workerData.tables) {
  db.exec('CREATE TABLE ' + name + ' (' + cols + ')')
  let stmt = db.prepare('INSERT INTO ' + name + ' VALUES (' + cols.map(() => '?') + ')')
  for (let row of rows) stmt.run(...Object.values(row))
}
db.exec('PRAGMA query_only=ON')
let rows = []
for (let r of db.prepare(workerData.query).iterate()) {
  rows.push(r)
  if (rows.length >= 200) break
}
parentPort.postMessage(rows)
