import {spawnSync} from 'node:child_process'

// Public reads, provider extensions, funded wallets and deployment are excluded.
for(const [script,...args] of [
  ['build-onyx.mjs'],['test-unit.mjs'],['test-chain.mjs'],['test-security.mjs'],
  ['test-settlements.mjs'],['test-onyx.mjs','--mainnet']
]){
  console.log('Running compact realm:',script,...args)
  const run=spawnSync(process.execPath,[script,...args],{
    env:{...process.env,PAIRSEND_LOCAL_VERSION:'v2'},stdio:'inherit',windowsHide:true
  })
  if(run.error)throw run.error
  if(run.status!==0)process.exit(run.status??1)
}
