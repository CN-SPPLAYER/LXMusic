import { saveData, getData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'

export type ListOperation = LX.Sync.List.ActionList

let operationQueue: ListOperation[] = []
const STORAGE_KEY = storageDataPrefix.sync + 'op_queue_v2'

export async function logOperation(operation: ListOperation): Promise<void> {
  operationQueue.push(operation)
  await saveData(STORAGE_KEY, operationQueue)
}

export function getOperationQueue(): ListOperation[] {
  return [...operationQueue]
}

export async function clearOperationQueue(): Promise<void> {
  operationQueue = []
  await saveData(STORAGE_KEY, [])
}
