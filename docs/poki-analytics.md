# Poki playtest statistics

Every Poki build (`build:poki`, `build:poki-playtest`, …) reports through `PokiSDK.measure(category, what, action)`
(`src/umbrella/playtestStats.ts`). Other builds send nothing. Campaign levels only, no personal data.

`<L>` is `l05_id7`: "Level 5" in this build's order, level id 7. Compare across builds by the id.

In the Events table, **Started / Completed / Failed** are counts of events and **Gameplays** is the number of sessions.

| Category | What | How to read it |
| --- | --- | --- |
| `level` | `<L>` | Started = visits, Completed = won, Failed = left for another level. Started − both = quit on it |
| `attempt` | `<L>` | One per spawn. Failed ÷ Started = share of attempts lost |
| `death_all` | `<L>` | Deaths on the level. Divide by its `level` Gameplays for deaths per player |
| `death_enemy` / `death_fall` / `death_splat` | `<L>` | By an enemy or hazard / out of the world / hard landing, wall slam or crush |
| `death_by` | `<L>_mine` … | Which hazard killed |
| `hurt` | `<L>` | Life points lost without dying |
| `restart` | `<L>` | The player restarted a live attempt |
| `session_deaths` | `n001` … `n080` | Gameplays = sessions with at least that many deaths |
| `umbrellas` | `<L>` | Completed ÷ Started = share of golden umbrellas collected |
| `medallion` | `<L>` | Completed ÷ Started = share of medallions collected |
| `level_time` | `<L>_s0030` … | Gameplays = sessions that played the level at least that long (quitters included) |
| `clear_time` | `<L>_under030` … | Time spent on a won level, all attempts |
| `first_input` | `<L>_under002` … `_never` | Seconds from the end of the first beam-in to the first move or umbrella press |
| `reached` | `l05` | Sessions that reached the level. The drop between rows is where the highest level ends |
| `session_time` | `s0030` … `s1800` | Sessions with at least that much play |
| `quit_level` | `<L>` | Page hidden or closed on this level |
| `quit_at` | `<L>_x02_y01` | Where: cell of 320 × 320 world units, from the top left |
| `quit_state` | `<L>_play` / `_dead` / `_win` / `_menu` / `_intro` | What was on screen |
| `quit_after` | `s0000` … | The last session time mark passed |
| `quit_returned` | `all` | Times a hidden page came back: subtract from the quits |

## Limits

- Times are simulated play: menus, ads, the beam-in and a hidden tab do not count.
- The `quit_*` rows are sent while the page is hidden or torn down; Poki may lose some. `level`, `level_time`,
  `reached` and `session_time` are sent during play and give the drop-off without them.
- A tab switch counts as a quit until `quit_returned` takes it back (the return is not tied to a level).
- Going through a Bonus Room gate counts as leaving the level (`level` Failed).
