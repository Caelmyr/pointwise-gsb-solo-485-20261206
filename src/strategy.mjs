import {cuts} from './play.mjs';
import {
  DEFAULT_GRAB_TARGET,
  GRAB_MAX_PULLS,
  grabPull,
  makeGrab,
} from './grab.mjs';

// Every line in 三手夺钢 is exactly Copper opening -> Slate reply -> Copper
// closing pull (or an early stop). This module enumerates that finite tree and
// evaluates openings by the two robust objectives the level asks for:
//   worstLead   = min over Slate replies of the best lead Copper can secure
//   minSteel    = min over Slate replies of the best Copper steel badges
// The target check is stricter and exact: for EVERY Slate reply there must be
// ONE legal Copper closing clamp satisfying lead>=L and steel>=T together.

export function outcomeOf(grab) {
  return {
    cu: grab.scores[0],
    sl: grab.scores[1],
    lead: grab.scores[0] - grab.scores[1],
    steel: grab.badges[0],
    slateSteel: grab.badges[1],
    board: grab.rails[0],
    over: grab.over,
    endReason: grab.endReason,
  };
}

function rankOf(o, target) {
  const meets = o.lead >= target.lead && o.steel >= target.steel ? 1 : 0;
  return [meets, o.lead, o.steel];
}

// Return the branch's closing options sorted best-first for the configured goal.
export function rankedOptions(options, target) {
  return options
    .map(option => ({...option, rank: rankOf(option.outcome, target)}))
    .sort((a, b) => {
      for (let i = 0; i < 3; i++) if (b.rank[i] !== a.rank[i]) return b.rank[i] - a.rank[i];
      return 0;
    });
}

// Evaluate one concrete Copper opening against every legal Slate response.
export function planOpening(rails, opening, target = DEFAULT_GRAB_TARGET) {
  const root = makeGrab(rails, {target});
  const first = grabPull(root, opening);
  const firstOutcome = outcomeOf(first);

  const branches = [];
  if (first.over) {
    // Slate has no legal clamp right after the opening: the level ends at one pull.
    branches.push({
      response: null,
      responseRecord: first.moves[0],
      boardAfterResponse: first.rails[0],
      options: [{move: null, early: true, outcome: firstOutcome}],
    });
  } else {
    for (const response of cuts(first.rails)) {
      const afterSlate = grabPull(first, response);
      const replyMoves = cuts(afterSlate.rails);
      let options;
      if (afterSlate.over || replyMoves.length === 0) {
        // Copper has no legal closing clamp: the level ends at two pulls.
        options = [{move: null, early: true, outcome: outcomeOf(afterSlate)}];
      } else {
        options = replyMoves.map(reply => {
          const afterCopper = grabPull(afterSlate, reply);
          return {move: reply, early: false, outcome: outcomeOf(afterCopper)};
        });
      }
      branches.push({
        response,
        responseRecord: afterSlate.moves[afterSlate.moves.length - 1],
        boardAfterResponse: afterSlate.rails[0],
        options,
      });
    }
  }

  const perBranch = branches.map(branch => {
    const leads = branch.options.map(o => o.outcome.lead);
    const steels = branch.options.map(o => o.outcome.steel);
    const ranked = rankedOptions(branch.options, target);
    return {
      branch,
      bestLead: Math.max(...leads),
      bestSteel: Math.max(...steels),
      bestForLead: branch.options.slice().sort(
        (a, b) => b.outcome.lead - a.outcome.lead || b.outcome.steel - a.outcome.steel)[0],
      bestJoint: ranked[0] ?? null,
      ranked,
    };
  });

  const worstLead = Math.min(...perBranch.map(p => p.bestLead));
  const minSteel = Math.min(...perBranch.map(p => p.bestSteel));
  const feasible = branches.every(branch =>
    branch.options.some(o => o.outcome.lead >= target.lead && o.outcome.steel >= target.steel));

  // Exact jointly guaranteed frontier: largest steel target achievable at a
  // given lead floor across every opponent branch.
  const steelGuaranteeAtLead = leadFloor => {
    let best = -Infinity;
    for (const t of [0, 1, 2, 3]) {
      const ok = branches.every(branch =>
        branch.options.some(o => o.outcome.lead >= leadFloor && o.outcome.steel >= t));
      if (ok) best = t;
    }
    return best === -Infinity ? null : best;
  };

  return {
    move: {track: opening.track ?? 0, start: opening.start, head: opening.head},
    label: `slot${opening.start + 1}:${opening.head}`,
    firstRecord: first.moves[0],
    boardAfterFirst: first.rails[0],
    firstOutcome,
    branches,
    perBranch,
    worstLead,
    minSteel,
    feasible,
    steelGuaranteeAtLead,
    responseCount: branches.length,
  };
}

export function paretoFront(plans) {
  return plans.filter(p => !plans.some(q =>
    q !== p &&
    q.worstLead >= p.worstLead &&
    q.minSteel >= p.minSteel &&
    (q.worstLead > p.worstLead || q.minSteel > p.minSteel)));
}

// Steel-first tie break: this level is about taking steel badges; among plans
// that meet the requested targets, guaranteeing more badges wins, then lead.
export function chooseSystemPlan(plans, target) {
  const guaranteed = plans.filter(p => p.feasible);
  const pool = guaranteed.length ? guaranteed : paretoFront(plans);
  return pool.slice().sort((a, b) =>
    b.minSteel - a.minSteel ||
    b.worstLead - a.worstLead ||
    a.label.localeCompare(b.label))[0] ?? null;
}

export function analyzeOpenings(rails, target = DEFAULT_GRAB_TARGET) {
  const target2 = {lead: target.lead ?? DEFAULT_GRAB_TARGET.lead, steel: target.steel ?? DEFAULT_GRAB_TARGET.steel};
  const openings = cuts(rails);
  const plans = openings.map(opening => planOpening(rails, opening, target2));
  const pareto = paretoFront(plans);
  const system = chooseSystemPlan(plans, target2);
  const anyFeasible = plans.some(p => p.feasible);
  return {rails, target: target2, openings, plans, pareto, system, anyFeasible};
}

// Live coaching after the real Copper first pull: follow the ACTUAL opening
// the player chose, not the originally adopted one.
export function adviceAfterFirst(grab, target = grab.target) {
  if (grab.moves.length !== 1 || grab.turn !== 1) return null;
  const opening = grab.moves[0];
  return planOpening(grab.rails.length === 1 ? [grab.moves[0].railsBefore] : grab.rails,
    {track: opening.track, start: opening.start, head: opening.head}, target);
}

// Live coaching for Copper's real third (closing) pull on the actual board.
export function adviceAfterSecond(grab, target = grab.target) {
  if (grab.moves.length !== 2 || grab.over) return null;
  const options = cuts(grab.rails).map(move => {
    const after = grabPull(grab, move);
    return {move, outcome: outcomeOf(after), meets: false, recommended: false};
  });
  for (const o of options) {
    o.meets = o.outcome.lead >= target.lead && o.outcome.steel >= target.steel;
  }
  const ranked = rankedOptions(options, target);
  if (ranked[0]) ranked[0].recommended = true;
  return {options: ranked, target};
}

export {GRAB_MAX_PULLS};
