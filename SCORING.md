# Life Quest scoring reference

The [score log](public/js/score-log.js) groups recorded changes by game date. Each unit has a separate daily total. A corrected walking total replaces its earlier value. Late entries appear on the date of the activity. Days with no score changes are omitted.

## Character XP

| Source | Calculation |
| --- | --- |
| Timed activities | Add saved minutes to the session. Each complete step earns the activity rate. Carry leftover minutes forward. |
| Walking | 1 XP at the current goal, then 0.5 XP per additional full 1,000 steps. Missing the daily target costs 1 XP and 0.25 STR. |
| Consistency | Each completed inactivity interval costs 1 XP and 0.25 END. |
| Exercise | After seven days, missing the rolling stage target costs 1 XP and 0.25 END, at most once every three days. |
| Entertainment | Each full hour beyond the allowance and bank costs 1 XP, or 2 XP with the four-hour allowance. |
| Care groups | Each group earns 1 base XP per 0.50 eligible positive CHA. Progress toward the next XP carries over. Self-perception and Invisalign do not feed these groups. |
| Invisalign | Under 8 hours and 8 to under 15 each cost 0.25 XP. 15 to under 20 earns 0.25 XP. 20+ earns 0.50 XP. A cleared or absent entry scores zero. |
| Collapse | A third or later collapse within the rolling window can remove XP above the stable checkpoint. The recorded rollback appears once. |

Recovery halves activity, walking and pooled care earnings. Direct wear adjustments and penalties stay fixed. Activity settings can override the defaults in [rules.js](public/js/rules.js). See [activities.js](public/js/activities.js), [day-cycle.js](public/js/day-cycle.js) and [game.js](public/js/game.js) for settlement.

## Walking progression

Start at 4,000 steps. Hit that goal on 10 consecutive game days to unlock 5,000 the following day. A fresh streak of 10 days at 5,000 unlocks 6,000, the permanent maximum. Missing a day resets only the current streak. Extra steps cannot skip a stage. A late entry can fill a gap, but closed days keep their recorded XP and penalties. The stretch target stays at 8,000.

## Attributes

- Each ten qualifying days for an active attribute earn one point. A regular day with at least two qualifying activities and no qualifying consistency penalty counts toward END. Exceeding a commitment counts toward WIL. Each earns one point per ten qualifying days.
- Every recorded care action contributes its full CHA value. Repeatable actions count each session up to their individual limits. Brushing (+0.05) and a face wash (+0.10) together add +0.15 CHA.
- Wear contributes −0.25, −0.10, +0.05 or +0.10 CHA in ascending bracket order. Self-perception contributes −0.10, +0.05 or +0.10 CHA.
- See [care.js](public/js/care.js) for care items and missed intervals. [Late entries](public/js/past-logs.js) credit the difference without replaying a closed day.
