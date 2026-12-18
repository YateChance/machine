import {writeFile} from 'node:fs/promises'
import {createModel} from '../src/model.js'

const model=createModel()
const catalog={units:'mm',mass:'g (estimate)',summary:model.summary(),removalOrder:model.order,instances:model.parts.map(part=>part.meta)}
await writeFile('docs/BOM.json',JSON.stringify(catalog,null,2)+'\n')
