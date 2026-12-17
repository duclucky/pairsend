import {spawnSync} from 'node:child_process'
import {bin,root} from './chain.mjs'
const run=spawnSync(bin('gno'),['test','-root-dir',root,'-v','.'],{cwd:process.env.PAIRSEND_LOCAL_VERSION==='v2'?'realm-v2':'realm',stdio:'inherit',windowsHide:true})
if(run.error)throw run.error
process.exitCode=run.status??1
