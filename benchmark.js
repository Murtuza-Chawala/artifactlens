import fs from 'node:fs'
import assert from 'node:assert/strict'
import {preview} from './lens.js'
import {stringify} from 'yaml'
for(const [name,folder] of [['jsdom','lib'],['yaml','dist'],['minimatch','dist']]){
 const root='node_modules/'+name+'/'+folder
 const spec=stringify({jobs:{build:{steps:[{uses:'actions/upload-artifact@v7',with:{path:root+'/\n!'+root+'/**/*.map'}}]}}})
 const expected=fs.readdirSync(root,{recursive:true}).filter(p=>!p.endsWith('.map')&&fs.statSync(root+'/'+p).isFile()).map(p=>p.replaceAll('\\','/')).sort()
 const start=performance.now()
 const report=await preview(spec)
 const elapsed=Math.round(performance.now()-start)
 assert.deepEqual(report.uploads[0].rows.filter(r=>r.member).map(r=>r.member).sort(),expected)
 assert.equal(report.bytes,expected.reduce((sum,p)=>sum+fs.statSync(root+'/'+p).size,0))
 console.log(name, expected.length,report.counts.Excluded,report.bytes,elapsed)
}
