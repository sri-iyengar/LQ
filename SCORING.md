# Life Quest scoring reference

The [score log](public/js/score-log.js) groups recorded changes by game date. Each unit has a separate daily total. A corrected walking total replaces its earlier value. Late entries appear on the date of the activity. Days with no score changes are omitted.

## Study tracks

Study Theory and Study Career are optional labels on the same Study quest. The existing date-specific minimum, carry, XP, attributes, streak and penalty history remain shared. With a 30-minute minimum, no carry and no recovery modifier, 20 minutes of Theory and 10 minutes of Career earn 1.5 XP together. The session that crosses the threshold can include XP for earlier minutes.

Use **Today → Study → + Log** once per practice type. A timer retains its label. The whole-day form labels only the additional minutes. In Activity History use **Edit** for an open session or **Label** for a closed one. Earlier saves without labels stay unclassified. Sessions CSV includes track and practice. The daily CSV columns marked “Of Study” divide the parent total and should never be added to it.

**Brain → Study** shows logged practice through the selected game date. Skill links illustrate possible task demands. The map, practice bars and dates of exam answers, coding problems and mock interviews do not assess performance or award points.

## Character XP

| Source                                  | Calculation                                                                                                                                                                                                                                  |
| --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Timed quests                            | Meet that date’s minimum to unlock all completed blocks, including earlier sessions that day. Time below the minimum stays on that date. A late entry can unlock it. Leftover minutes from qualifying dates carry toward XP only.            |
| Meditate                                | 0.10 XP per minute once qualified. Later stages requiring two sessions still need both.                                                                                                                                                      |
| Clean / Organize                        | 1 XP per 15 minutes, awarded every 5 minutes after qualifying. Round the daily total to hundredths. At 15, 20, 25 and 30 minutes the totals are 1, 1.33, 1.67 and 2 XP.                                                                      |
| Study and Create                        | 0.5 XP per completed 10 minutes once qualified. |
| Read / Learn                            | At 15 minutes on one game date, all minutes that day earn 0.05 XP each, including the first 15. Each extra minute earns another 0.05 XP. No carry across dates. Recovery halves the rate. |
| Create cap                              | 9 base XP across all sessions per game date (4.5 during recovery). Time beyond the cap is recorded without earning or banking XP.                                                                                                            |
| Exercise                                | 1 XP per completed 10 minutes after meeting the current stage minimum.                                                                                                                                                                       |
| Morning stretches and Evening stretches | Each quest earns 0.25 XP per completed 5 minutes. Each has its own 5-minute minimum and counts toward STR independently of Exercise.                                                                                                         |
| Office work                             | 180 minutes on one game date qualifies. Sessions combine. Each accumulated hour earns 0.5 XP even below the minimum. Partial hours carry toward XP only.                                                                                     |
| Office inactivity                       | Saturdays, Sundays and dates marked in Office work → Holidays pause the three-workday interval. A qualifying session on any date resets it. Changing the calendar leaves settled scores unchanged.                                           |
| Journaling                              | One completion per game day earns 1 XP (0.5 in recovery) and qualifies for Wisdom. Optional minutes count toward time accounting only. The default inactivity interval remains four consecutive missed days.                                 |
| Walking                                 | 1 XP at the current goal, then 0.5 XP per additional full 1,000 steps. Missing the daily target costs 1 XP and 0.25 STR.                                                                                                                     |
| Two-day consistency targets             | The first miss per activity in seven rolling game days is free. Later misses follow the escalating deductions below.                                                                                                                         |
| Other inactivity intervals              | Each completed interval of consecutive misses costs 1 XP and 0.25 END.                                                                                                                                                                       |
| Exercise                                | After seven days, missing the rolling stage target costs 1 XP and 0.25 END, at most once every three days.                                                                                                                                   |
| Entertainment                           | Overtime beyond the allowance and bank costs 1 XP per hour, or 2 XP with the four-hour allowance. Count every excess minute and round the daily deduction once to 0.01 XP. With six hours and no bank, 7h 55m costs 1.92 XP.                 |
| Care actions                            | Ordinary Care rewards earn twice their original base value in XP, before CHA scaling. Brushing earns +0.10 base XP, face wash +0.20 and socialization +0.40. Self-perception affects CHA only. Habit slips have a separate +0.002 XP reward. |
| Invisalign                              | Under 8 hours costs 0.50 XP from 27 December 2026 (0.25 XP for earlier dates). 8 to under 15 costs 0.25 XP. 15 to under 20 earns 0.25 XP. 20+ earns 0.50 XP. A cleared or absent entry scores zero.                                          |
| Collapse                                | A third or later collapse within the rolling window can remove XP above the stable checkpoint. The recorded rollback appears once.                                                                                                           |

Recovery halves activity, walking and care action earnings. Direct wear adjustments and penalties stay fixed. Activity settings can override the defaults in [rules.js](public/js/rules.js). See [activities.js](public/js/activities.js), [day-cycle.js](public/js/day-cycle.js) and [game.js](public/js/game.js) for settlement.

## Entertainment days

The first confirmed 8-hour or 10-hour claim sets day 1. Each block covers ten consecutive game dates. A late claim in a later block never moves the next reset. Skipping dates advances the schedule. A computer clock crossing midnight does not close the open game date.

| Days from activation       | 10-hour days | New 8-hour days | Unused 8-hour days  |
| -------------------------- | -----------: | --------------: | ------------------- |
| 1–10                       |            1 |               3 | Expire after day 10 |
| 11–20                      |            1 |               3 | Carry forward       |
| 21–30 and each later block |            1 |               2 | Carry forward       |

Unused 10-hour days always expire. Only one allowance can apply to a date. Choose or undo a claim on the open game day, even after logging time. Undoing the first claim cancels activation. The app saves confirmed choices as dated entries in `entertainmentDays`. Older saves begin with no claims.

The claimed limit replaces the ordinary allowance for that date. Entertainment neither spends nor adds banked minutes. The same per-minute calculation applies at 1 XP per hour in the six-hour phase and 2 XP per hour in the four-hour phase. For example, 9h on an 8h day before Level 0 costs 1 XP regardless of bank balance. Quests, streaks, full-day freezes and Collapse keep their normal rules.

## Morning and evening stretches

Each quest activates the first time its sessions total 5 minutes on one game date. Shorter days before activation earn no XP and trigger no penalties. A first qualifying late entry starts the penalty clock on the open game day. Choose morning or evening when logging. The app does not enforce clock times.

| Quest             | Target per rolling 7 days | Free misses | First deduction |
| ----------------- | ------------------------: | ----------: | --------------- |
| Morning stretches |                    5 days |           2 | Third miss      |
| Evening stretches |                    4 days |           3 | Fourth miss     |

The first excess miss costs 0.5 XP and 0.10 END. Further excess misses follow the same escalation as the rolling rule below, starting with 1.5 XP and 0.40 END. Each quest counts its own misses. Longer sessions earn more XP but qualify only one date. Completing both counts as one qualifying STR day and advances both quest streaks. Neither starts Exercise or counts toward its workouts. Recovery pays 0.125 XP per block.

## Cleaning Bank

Only Clean / Organize offers banking. On the open date, choose **Earn XP** for the normal calculation or **Bank** to save this session’s extra minutes after the daily minimum. For example, 25 minutes earns 1.67 base XP normally, or 1 base XP and 10 banked minutes. The bank holds 105 minutes. Overflow earns XP at the normal rate.

Use **Use bank** on a later open date to cover the remaining requirement, up to the available balance. The bank never spends automatically. With 10 minutes available, redeeming them and cleaning for 5 minutes in either order completes a 15-minute day and earns 1 base XP. Spending 15 minutes covers a whole day. The normal minimum, recovery rate, carry, quest streaks and consistency rules apply on the date of use. Only actual cleaning counts toward the time budget.

Partial withdrawals count toward that date only. If you cannot finish, return the minutes through **Activity history → Edit** before closing the date. A saved session’s optional `cleanBank` field records a deposit as positive minutes or a withdrawal as negative minutes. Older sessions have no transfer. Closed dates cannot originate new transfers. Deleting a date is blocked if it would invalidate later bank balances.

## Rolling seven-day rule

Study, Meditate and Clean / Organize default to this rule. It also applies to custom timed activities with a two-day inactivity target. Each activity uses its own minimum and miss history. When closing a missed date, count that date and its previous six game dates. Only the new miss incurs the deduction for its position in the window.

| Miss in the window | XP deducted for this miss | END deducted for this miss |
| ------------------ | ------------------------: | -------------------------: |
| 1                  |                         0 |                          0 |
| 2                  |                       0.5 |                       0.10 |
| 3                  |                       1.5 |                       0.40 |
| 4                  |                         2 |                       0.40 |
| 5                  |                         4 |                       0.40 |
| 6                  |                         6 |                       0.40 |
| 7                  |                         8 |                       0.40 |

Qualifying days and frozen misses cost nothing. They leave earlier misses in the window until each expires seven dates later. Missing Tuesday, Thursday, Saturday and Sunday costs 0, 0.5, 1.5 and 2 XP respectively. With seven consecutive misses the total is 22 XP and 2.10 END per activity. An eighth consecutive miss costs 8 XP because the first has expired.

Existing saves carry forward a pending miss. Previously charged pairs stay closed. Late qualifying logs remove misses from future counts without changing settled deductions or Collapse events.

## Care XP

**Notice a habit slip** earns +0.002 XP immediately for noticing each slip and deducts 0.005 WIL at day close. Use this when you followed the old habit. Use **Catch and correct a habit** when you caught the impulse and chose differently. Both counters are optional and unlimited. Recovery halves the slip reward to +0.001 XP. A full-day freeze prevents the WIL deduction. Correcting the count on the open day updates the reward and pending WIL. Late entries apply only the difference.

**Catch and correct a habit** earns +0.02 XP immediately and +0.01 WIL at day close per deliberate correction. Check it once, then use + for each additional correction. For example, leave your phone locked when you catch yourself reaching for it, or put an item back instead of leaving it out. There is no cap, minimum, streak or missed-day penalty. Stop counting when the behavior becomes automatic. During Collapse recovery each correction earns +0.01 XP and the full +0.01 WIL.

**Socialization** earns +0.40 XP and +0.10 CHA for each in-person meetup (+0.20 CHA through 26 December 2026). **Step outside my comfort zone** earns +0.10 XP and +0.05 WIL for each deliberate step. This adds to the existing passive Willpower rule. Both are optional, with unlimited repeats and no missed-day penalty. XP posts immediately at half rate during recovery and full rate otherwise. Attributes settle at day close. Neither counter adds time.

Bathing, brushing, hair, face, body skincare, getting ready and custom actions count immediately. Unchecking or reducing today's count removes the corresponding XP. Starting the next day settles CHA, WIL and Invisalign XP without paying again. A late entry earns only the increase at that date's recovery rate.

When opening an older save, each group's unused balance converts once at the old rate of 1 XP per 0.50 CHA. The score log lists this separately as carried care XP on the open day. Existing checks for the open day earn their own XP. Closed records stay unchanged.

## Walking progression

Start at 4,000 steps. Hit that goal on 10 consecutive game days to unlock 5,000 the following day. A fresh streak of 10 days at 5,000 unlocks 6,000, the permanent maximum. Missing a day resets only the current streak. Extra steps cannot skip a stage. A late entry can fill a gap, but closed days keep their recorded XP and penalties.

## Attributes

- Each ten qualifying days for an active attribute earn one point. A regular day with at least two qualifying activities and no qualifying consistency penalty counts toward END. Every ten such days earn one END point.
- From the 27 December 2026 game date, each Care action with an original +0.05 CHA reward earns +0.001 CHA. Socialization earns 50% of its original CHA. Other routine Care rewards and deductions use 10%. Late entries use the rate for their recorded date. The original base values still determine XP. WIL stays unchanged.
- Each repeat counts separately. Brushing (+0.001) and a face wash (+0.010) together add +0.011 CHA and +0.30 base XP. A missed Care interval costs 0.020 CHA.
- Wear contributes −0.025, −0.010, +0.001 or +0.010 CHA in ascending bracket order. Self-perception contributes −0.010, +0.001 or +0.010 CHA.
- See [care.js](public/js/care.js) for care items and missed intervals. [Late entries](public/js/past-logs.js) credit the difference without replaying a closed day.

## Perseverance (PER)

PER starts on the open game date when the update loads. Work already logged on that date counts. Earlier dates and pre-existing attribute balances are excluded. This passive attribute leaves XP, levels, penalties and the other attributes unchanged.

| Quest                                                       | Extra effort for +0.01 PER |
| ----------------------------------------------------------- | -------------------------- |
| Exercise, Meditate and each stretch quest                   | 2 minutes                  |
| Clean / Organize                                            | 5 minutes                  |
| Study, Read / Learn, Create and other ordinary timed quests | 10 minutes                 |
| Office work                                                 | 60 minutes                 |
| Walking                                                     | 1,000 steps                |

Combine actual sessions per quest per game date. Subtract that date’s minimum, then count only complete extra blocks. A two-session meditation target requires both qualifying sessions and deducts both minimums. Carry from other dates, recovery multipliers and the Create XP cap do not affect PER. Journaling, Life, entertainment and Care actions earn no direct PER.

For example, 45 minutes of cleaning with a 15-minute target earns +0.06 PER whether the 30 extra minutes are banked or paid in XP. Redeeming them later adds no physical minutes. Open-day effort is previewed live and settles at day close. Later additions credit the difference for that quest and date. Deleting a date removes its direct effort awards.

Separately, each full point of positive END awards and each full point of positive WIL awards earns +0.10 PER. Fractions accumulate independently across dates. All positive WIL entries count, including comfort-zone steps and habit corrections. Penalties do not reduce these counters. Bonuses post when their source awards settle. Previously paid milestones stay credited after day deletion and cannot be paid twice on re-entry.

## Willpower from continuity

- Each block of 10 consecutive game days with at least one qualifying quest earns +0.5 WIL. Different quests can qualify on different days. A second quest on the same day does not advance the overall streak twice.
- Each individual quest also earns +1 WIL per 10 consecutive qualifying days. Completing Journaling and Study every day for 10 days earns +2.5 WIL in total.
- A missed day breaks only the affected streaks. Previously earned WIL stays. The separate +0.05 WIL per comfort-zone step still applies. Care, Life and entertainment do not count as qualifying quests.
- Progress starts on the open game date when the update loads. Earned WIL is preserved. Unfinished progress from the old rule counts toward the first overall block only.
- Late entries from the switch date onward can reconnect streaks. The [continuity calculation](public/js/continuity.js) credits only newly completed blocks. Deleting a past day retains settled qualification credit under the existing deletion rule. It cannot pay twice when re-entered.
- See [rules.js](public/js/rules.js) for the block length and rates. The Skills screen shows overall progress on the WIL tile and individual progress beside each skill.

## Freezes

- Earning a level still awards a golden egg at each new highest level. Exchanging one egg buys either three separate task freezes or one full-day freeze. The redemption ledger records the cost once. Collapse only takes unspent eggs.
- A task freeze protects the selected quest or Care category. A missed frozen quest pauses its own Willpower streak, walking streak, inactivity count or exercise window. It does not protect the overall Willpower streak or other tasks. A protected miss cannot form a penalty pair. The seven-day pairing window still uses calendar dates.
- A full-day freeze protects all tasks and both Willpower streaks. It blocks negative XP and attribute entries, including recorded wear and entertainment penalties. It keeps the entertainment bank unchanged, prevents Collapse and pauses checkpoint progress. Earlier losses remain. An existing recovery period keeps its original dates.
- Logging real work still earns credit at the applicable rate. A frozen rest date gives no automatic completion or XP. Late entries on protected dates can count toward a streak without awarding a block twice. Freeze uses become final when the game date closes.

## Time accounting and penalty history

The [daily budget](public/js/time-budget.js) reserves eight hours for sleep and rest. Logged productive time, office work, entertainment and Life count toward the remaining 16 hours. Overlapping timer minutes count once. Manual entries and older sessions without timestamps count in full. Steps and checkboxes add no minutes. Life, unused time and time beyond the budget have no effect on scores, commitments or entertainment allowance.

[Penalty history](public/js/penalties.js) shows recorded deductions, pairing related XP and attribute losses for the same date. It cannot reconstruct individual deductions from older saves that only kept aggregate losses.
