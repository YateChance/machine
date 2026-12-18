import { Matrix4, Vector3 } from 'three'
import { node } from '../spec/bom-schema.js'

export const pitch = 18.8
const axes = {R:[0,1], L:[0,-1], U:[1,1], D:[1,-1], F:[2,1], B:[2,-1], X:[0,0], Y:[1,0], Z:[2,0]}
export const inverse = move => move.endsWith("'") ? move[0] : move + "'"
export const undo = moves => moves.slice().reverse().map(inverse)
export const initialPattern = ['R', 'U', "F'", 'L','U', 'R',"D'",'F']
const identity = [1,0,0, 0,1,0, 0,0,1]

export function decode(input) {
  const move = input.trim().toUpperCase().replace(/^(?:CUBE\s*)?ROLL[\s_-]*/, '').replace(/[’′]/g,"'")
  if (!/^[RLUDFBXYZ]'?$/.test(move)) throw Error('Unknown move: ' + move)
  const [index, side] = axes[move[0]]
  const axis = new Vector3().setComponent(index, 1)
  const sign = (move.length === 2 ? 1 : -1) * (side || 1)
  return {move, index, axis, side, sign, roll:side === 0, radians:sign*Math.PI/2}
}

function quarter(values, index, sign) {
  const first = (index + 1) % 3, second = (index + 2) % 3
  for (let base = 0; base < values.length; base += 3) {
    const temp = values[base+first]
    values[base+first] = -sign * values[base+second] || 0
    values[base+second] = sign * temp || 0
  }
}

export class Cube {
  cells = []
  history = []
  active = null
  constructor(root) {
    this.root = root
    this.pivot = node(root, [0,0,0], 'activeSlicePivot')
    for (let ix=-1; ix<=1; ix++) for (let iy=-1; iy<=1; iy++) for (let iz=-1; iz<=1; iz++) {
      const home = [ix,iy,iz], group = node(root, home.map(value => value*pitch), 'cubie:'+home.join())
      this.cells.push({home, group, grid:home.slice(), basis:identity.slice()})
    }
  }
  snap(cell) {
    this.root.add(cell.group)
    cell.group.position.fromArray(cell.grid).multiplyScalar(pitch)
    const basis = [0,3,6].map(start => new Vector3().fromArray(cell.basis,start))
    cell.group.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(...basis)).normalize()
  }
  begin(move) {
    if (this.active) throw Error('Slice already moving')
    const action = decode(move)
    action.cells = this.cells.filter(cell => action.roll || cell.grid[action.index] === action.side)
    this.pivot.quaternion.identity()
    for (const cell of action.cells) this.pivot.add(cell.group)
    this.active = action
    this.turn(0)
    return action
  }
  turn(phase) {
    this.active.angle = this.active.radians * phase
    this.pivot.quaternion.setFromAxisAngle(this.active.axis, this.active.angle)
  }
  finish(commit = true) {
    if (!this.active) return
    const {cells, index, sign, move} = this.active
    for (const cell of cells) {
      if (commit) {
        quarter(cell.grid,index,sign)
        quarter(cell.basis,index,sign)
      }
      this.snap(cell)
    }
    if (commit) {
      if (this.history.at(-1) === inverse(move)) this.history.pop()
      else this.history.push(move)
      if (this.solved()) this.history.length = 0
    }
    this.pivot.quaternion.identity()
    this.active = null
  }
  apply(sequence) {
    for (const code of sequence) { this.begin(code); this.finish() }
  }
  reset(sequence = []) {
    this.finish(false)
    for (const cell of this.cells) {
      cell.grid = cell.home.slice()
      cell.basis = identity.slice()
      this.snap(cell)
    }
    this.history.length = 0
    this.apply(sequence)
  }
  solved() {
    return this.cells.every(cell => cell.grid.every((value,index) => value === cell.home[index]) &&
      cell.basis.every((value,index) => value === identity[index]))
  }
  state() {
    return {solved:!this.active && this.solved(), history:[...this.history], move:this.active?.move || '',
      angle_deg:(this.active?.angle || 0)*180/Math.PI, sliceCount:this.active?.cells.length || 0,
      cells:this.cells.map(({grid,basis,home}) => ({home, grid:[...grid], basis:[...basis]}))}
  }
}
