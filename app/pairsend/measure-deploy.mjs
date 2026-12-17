import {startChain} from './chain.mjs'
import assert from 'node:assert/strict'
const local=await startChain('v1')
try {
  for(const compact of [false,true]){
    const result=await local.installCandidate(compact)
    console.log(JSON.stringify(result))
    assert.equal(result.status,'live')
    assert.ok(result.storage>0)
    assert.equal(result.events.filter(e=>e['@type']==='/tm.StorageDepositEvent').reduce((n,e)=>n+parseInt(e.fee_delta),0),result.storage)
  }
}finally{local.close()}
