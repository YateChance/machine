export function validateRubric(rubric) {
  const {objective, visual, threshold, points} = rubric
  const rows = [...objective, ...visual]
  const total = items => items.reduce((sum, item) => sum + item.weight, 0)
  if (threshold !== .8 || JSON.stringify(points) !== '[0,0.25,0.5,0.9,1]' || objective.length !== 10 || visual.length !== 5 || total(objective) !== 75 || total(visual) !== 25 || rows.some(item => !Number.isInteger(item.weight) || item.weight < 1) || new Set(rows.map(item => item.id)).size !== 15 || visual.some(item => item.anchors.length !== 5)) throw Error('Invalid frozen scoring contract')
}

export function score(rubric, measured, review) {
  validateRubric(rubric)
  let objective = 0, visual = 0
  const criteria = {}, losses = {}
  for (const {id, factor, scope, weight} of rubric.objective) {
    const measurement = measured[id]
    if (!measurement || !Object.keys(measurement.checks).length || Object.values(measurement.checks).some(value => typeof value !== 'boolean')) throw Error('Incomplete measurement: ' + id)
    const failed = Object.keys(measurement.checks).filter(key => !measurement.checks[key])
    const earned = failed.length ? 0 : weight
    objective += earned
    if (failed.length) losses[factor] = {points: weight, scope, failed}
    criteria[id] = {method: 'check', status: failed.length ? 'FAIL' : 'PASS', weight, earned, failed, ...measurement}
  }
  const offline = review.status === 'SKIPPED_OFFLINE'
  if (!offline) {
    if (review.status !== 'SCORED') throw Error('Unresolved visual evidence')
    for (const {id, weight, view} of rubric.visual) {
      const rating = review.ratings.find(item => item.id === id)
      if (!rating || !Number.isInteger(rating.score) || rubric.points[rating.score] === undefined) throw Error('Unresolved visual rating')
      const earned = rubric.points[rating.score] * weight
      visual += earned
      if (earned < weight) losses[id] = {points: weight - earned, view, reason: rating.reason}
      criteria[id] = {method: 'judge', status: 'SCORED', weight, earned, ...rating}
    }
  }
  const geometry = measured['T.grounding_and_envelope'].checks
  const steering = measured['T.ackermann_steering_and_clearance'].checks
  const gates = {metric_uv: geometry.metricUV, orientation: measured['T.1dof_pin_purity'].checks.swing, penetration: steering.clearance, physical_catalogue: geometry.catalogue, mapped_finishes: geometry.mappedFinishes}
  const reward = (objective + visual) / (offline ? 75 : 100)
  const pass = reward >= rubric.threshold && Object.values(gates).every(Boolean)
  const terminal = {status: 'VALID', reward, partial_reward: reward, pass, accepted: pass, Q: reward * 100, training_mask: 1, invalid_submission: false}
  return {terminal, objective_points: objective, visual_points: offline ? null : visual, denominator: offline ? 75 : 100, visual_judge: review.status, judge_attempts: review.attempts, judge_tokens: review.total_tokens ?? null, criteria, gates, losses}
}
