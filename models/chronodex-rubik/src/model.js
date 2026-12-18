import {Assembly} from './assembly.js'
import {driveBay,pedestal} from './drive.js'
import {wrist,palm} from './wrist.js'
import {fingers} from './fingers.js'
import {Speedcube} from './cube.js'
import {seek} from './motion.js'

export function buildModel(){
  const model=new Assembly()
  pedestal(model);driveBay(model)
  const hand=wrist(model)
  palm(model,hand);fingers(model,hand)
  model.cube=new Speedcube(model,hand)
  seek(model,0)
  return model.finish()
}
