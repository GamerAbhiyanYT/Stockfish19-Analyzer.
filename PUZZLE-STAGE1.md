# Stage 1 — Puzzle Improvement

## Implemented

- Hint 1 identifies the exact source piece and square.
- Hint 2 highlights the exact destination square and draws a directional arrow.
- Hint 3 explains the tactical idea using the actual puzzle move (capture, check, promotion, or improving a piece).
- After the third incorrect attempt, the puzzle enters a coach-solution state. The correct source and destination squares are highlighted, an arrow is shown, and the coach explains the solution.
- Puzzle answers are checked against the expected UCI move. An unrelated checkmating move is no longer accepted as a substitute.
- Puzzle board supports tap-to-move and pointer drag-and-drop.
- Incorrect and correct move highlights use translucent overlays.
- Next uses a two-step confirmation: Next → Sure?/Yakin? (red) → next puzzle.
- The coach is an inline vector humanoid robot with animated idle body movement, blinking eyes, and talking mouth. The vector artwork is embedded in the app and does not need a network request.

## Manual acceptance checklist

- [ ] Hint 1 highlights only the correct source square.
- [ ] Hint 2 shows exactly one arrow and the correct destination square.
- [ ] Hint 3 describes the actual move and tactical idea.
- [ ] Three incorrect answers reveal the solution arrow and both square highlights.
- [ ] The coach character animates while the solution explanation is visible.
- [ ] A non-solution move is rejected even if it happens to give checkmate.
- [ ] Tap and drag both make legal puzzle moves.
- [ ] Illegal drag does not change the position.
- [ ] Next requires two taps and the first tap changes the button to a red confirmation state.
- [ ] Existing puzzle rating and history remain intact.

## Scope

This stage changes only Puzzle behavior and styling in `study.js` and `px.css`. The shared board renderer's pointer support is used by the Puzzle board only in this stage; rollout to every chessboard belongs to the Global Chessboard stage.
