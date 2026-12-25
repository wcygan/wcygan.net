# anton: House with a drawer

**The lesson.** A basement can answer the internet without opening a door to it. The basement reaches out first, and requests come in over that connection.

**What must stay true**

- The basement opens the connection to Cloudflare. Neither Cloudflare nor a visitor can open one to the basement.
- Request and answer use that same connection, through Cloudflare. Without it, a visitor gets an error from Cloudflare, and nothing reaches the house.
- Any one of the three can fail. With two down, the last has no majority, so the model must not show it carrying on.
- Only a real request may show milliseconds, and the page doesn't know which of the three computers answered it.

**Facts and numbers to keep.** The button sends a real request to echo.wcygan.net and shows the measured milliseconds. It says when it waits, and after 8 seconds that the basement didn't answer. It has to work without 3D too, where Model hides its controls. Browser, Cloudflare, basement stay in that order.

**The object.** A small white house without a door. Its basement is cut open: inside are three black computers and the handle of a drawer that leads out through the wall, as at a night pharmacy. Outside, an arm marked Cloudflare holds an orange cup: your request.

**How it works.** The drawer is the connection. Its only handle is inside and its front is smooth, so nobody outside can open it: the basement pushes it out to Cloudflare first. The cup rides in, and comes back in the same drawer. Three computers turn wheels under its bar; one can fall over, and two still move it.

**What the reader does.** A button sends a real request. A choice: all well, one computer down, or not connected. Can a stranger get in if the basement doesn't reach out? No. Only real requests show milliseconds.

**How it opens.** The drawer is halfway out, and your cup waits on Cloudflare's arm. By itself, the drawer slides on and stops under the cup.

**Sentences to start from**

- My basement is pushing its drawer out to Cloudflare.
- That was a real request. My basement answered in {ms} ms.
- One computer fell over. The other two still move the drawer.
- All three run, but the drawer is shut, and it has no handle on your side.
- My basement didn't answer. Try again in a minute.

**Its known weakness.** The real connection stays open and carries many requests at once. And not all three push: the template runs two copies of cloudflared, and replacing one can take minutes.

**The other drawings of this post.** The photo stays on top, unchanged. It shows the real thing, and its caption names the computers by their blue lights, so give each of the three in the model one small blue light. The drawing goes: the model shows the same way and takes over its button. The Talos part needs no picture.

**The text.** Order, and one short line. "cloudflared runs in the basement and connects out to Cloudflare, …" moves above the model, because it explains the drawer. After it: "You can try it here. The drawer is that connection:". The sentence about Envoy Gateway stays below. No claim changes.

## Directions from the design lead (they win where they differ from the above)

- One object: a doll's house on a thick block of earth. The basement is a room cut into the front of that block, so it
  is plainly below the ground. The house on top is simple and white: walls, a pitched roof, a chimney, two windows, no door.
- The drawer is a long tray that slides sideways out of the block, through a hole just its size. Inside the basement you see its
  black handle, and three small computers beside it, each with one small blue light. The end outside is smooth.
- Outside, to the right, a post with an arm, "Cloudflare" printed on it, holds the orange cup above the place where the drawer arrives.
- Leave out the wheels under the bar if they get in the way: the computers may simply push the handle. Two must still do it when one has fallen over.
- `SLUG.tsx` does the real request, as the drawing does today (same address, same 8 seconds), and tells the machine
  (`one.send()`, `one.answered(ms)`, `one.failed()`). The machine itself knows nothing of the network, so tests can play both ends. The cup is
  inside for as long as the request takes, and at least 0.6 s. Only a real answer may show milliseconds.
- Main action: "Send a request". Beside it a Choice with the three situations. When the drawer isn't out, nothing can be sent, and the sentence says why.
  Pressing a computer on the model knocks it over or sets it up again; the black handle opens or shuts the drawer.

# ascii-animation: Hot dog flip clock

**The lesson.** On the site nothing turns. You see still pages of letters, one after another, each made beforehand from one photo of a model.

**What must stay true**

- The browser gets only the letters. Model, photos and script were finished before, so the letters can't react to the model.
- One photo gives one whole page, in equal steps around a full circle. Between two photos there is nothing. After the last comes the first.
- Letters never travel. The grid stands still, and from one page to the next only about 117 of its 4,100 squares change.
- Each square gets its letter from how bright the photo is there, and its color from what covers it. Nothing is picked by shape.

**Facts and numbers to keep.** As real text: 120 pages of 100 by 41 letters in three colors (bun, sausage, mustard) on a dark ground, about 30 a second, so one turn takes 4 seconds. Reduced motion shows the first page. The credit to jeremy (CC-BY) has to stay.

**The object.** A flip clock that shows 12 pages of letters instead of the hours: black flaps, a white bun, an orange sausage. On top, a wooden hot dog stands on a turntable geared to the same shaft. A black knob at the side turns both.

**How it works.** A catch holds each flap until the knob has gone a full notch, then lets one fall, as the site's timer shows one page per tick. So you only ever see a whole page standing still. A notch also turns the hot dog 30 degrees: page 3 is its photo at notch 3. Page 1 follows page 12.

**What the reader does.** Flip pushes the knob: pages race, then slow down to one at a time. A switch lifts the hot dog off. What if the model is gone? The pages still show it turning.

**How it opens.** Page 2 is up, the hot dog above it at the same angle, the next flap already leaning. By itself the clock flips three pages, each slower, and stops.

**Sentences to start from**

- Page 2 of 12: a photo of the hot dog from this side, turned into letters.
- The hot dog turns. The pages don't: each stands still until the next one falls.
- The hot dog is gone. The 12 pages made from it are all still here.
- There is no hot dog any more, and the pages still show one turning.

**Its known weakness.** The hot dog turns in step with the pages, which looks live until you lift it off. And 12 pages jump 30 degrees, where the real 120 move 3.

**The other drawings of this post.** The spinning ASCII hot dog stays first, as real text. It is the subject, and the clock only explains it. The clock goes below the list. It shows every tenth of those 120 pages, coarser, at 32 by 12 letters, which reads at phone width: (a sketch that was not kept) Give the original a labelled figure, and rest it while out of view.

**The text.** None has to change. Two short additions would help. Step 4 could end: "The page only gets the letters." And before the clock: "A flip clock works the same way. This one has 12 pages. Mine has 120." The 120 comes from the data file.

## Directions from the design lead (they win where they differ from the above)

- The spinning ASCII hot dog stays the first thing in the post, exactly as it is. The clock comes where the text explains how it is made.
- The clock is the object: a compact table clock with rounded ends, two feet, one pair of half pages, and a black knob at its side. The wooden hot dog on
  its small turntable stands on top, about half as wide as the clock. Bun white or warm white, sausage orange.
- The pages are letters printed with `print(row, size, { mono: true, paint })`, one print for each row and color. Black flaps are fine here, they are the
  page's dark ground, but then make the knob clearly a knob.
- Only four halves are ever visible: the upper half of the next page, the lower half of this one, and both sides of the falling flap. Use a joint for each half
  page and `show` only what can be seen.
- Rows of 12 pages from the author's own animation data, smaller (see the check in the note above). Put them in your machine file as short strings,
  as few characters as still show a hot dog turning. It has to read as a hot dog on a phone: test that first, before anything else.
- One flap takes about 0.35 s, falls faster and faster, and lands with a tiny knock.

# batching: Half-price Ferris wheel

**The lesson.** You pay half because the provider picks the moment: your requests fill places that others leave empty. Sending many together is not the reason.

**What must stay true**

- The discount is for letting the provider choose when, within 24 hours. A batch of one request is half price as well.
- The price never depends on the wait: a batch that runs at once still costs half, and a slow one costs no less.
- A batch must never push out or delay a request that can't wait. It only gets room that others leave.
- Each request in a batch runs by itself, on the same model. Answers come back in any order, and most batches take minutes.

**Facts and numbers to keep.** One job of 10,000 requests costs $40 answered right away and $20 within a day, drawn as four ten-dollar coins against two. The gates say full price and half price, and the last sentence says $20 instead of $40.

**The object.** A Ferris wheel with six cabins, each for one peg. At the bottom it passes two gates: first full price, then half price. Blue pegs are people who can't wait. Four orange pegs are your batch, 2,500 requests each. A black hub turns the wheel.

**How it works.** One cabin holds one peg, and the wheel turns with empty cabins too: that is why a leftover one is cheap. It reaches the full-price gate first, so whoever can't wait goes first. At your gate a taken cabin passes by, and an empty one picks up an orange peg. Riders step off just before the first gate.

**What the reader does.** Turn moves the wheel one cabin. A choice sets a quiet, normal or busy hour. What if everyone asks at once? What if nobody else does: do I still pay half?

**How it opens.** Two orange pegs are riding, and two wait behind a taken cabin. The wheel turns by one: the next cabin is empty, and an orange peg gets in.

**Sentences to start from**

- 2,500 requests are answered, 5,000 are riding and 2,500 are in line.
- Somebody who can't wait got this cabin. Yours stay in line.
- This cabin came round empty, so 2,500 of your requests got in.
- Nobody else is asking. Your batch doesn't wait, and still costs half.
- All 10,000 requests are answered, for $20 instead of $40.

**Its known weakness.** Providers don't publish how they schedule, so full price always going first is an assumption. Real answers return in any order, and unfinished requests expire after 24 hours.

**The other drawings of this post.** There is only one drawing, the coins, and the wheel replaces it. The muffin photo can stay, but it hints at the wrong reason, that baking many at once is what saves money. So the wheel has to show the riders of one batch getting in separately, among strangers.

**The text.** Two. The line above the drawing must now give the prices: "Answered right away, that costs $40. In a batch, it costs $20." The first paragraph should say what the discount is for: the provider has 24 hours and picks the moment. OpenRouter's announcement of its Batch API says exactly that, so it can be linked.

## Directions from the design lead (they win where they differ from the above)

- The wheel is the whole picture: large, seen a little from the side, on an A-shaped stand. Six cabins, open cups that always hang level, each just
  big enough for one peg. A black crank or knob at the hub turns it.
- The two platforms at the bottom are short steps with printed signs, "full price" and "half price". The orange pegs queue on the second one, in a neat row.
  Blue pegs arrive at the first one.
- Riders that are done step off on the far side into a tray, so you can count orange pegs: done, riding, waiting. Always four orange ones in all.
- Riders step on and off only while the wheel stands still between two turns. One press is one sixth of a turn, about 1.2 s.
- Every hour ends: after all four orange pegs are done, the same button starts again with a new batch of four.

# change-data-capture: Ladder with tumbling signs

**The lesson.** The database already writes down every change, in order. Whatever follows that list catches up at its own pace, without asking the database.

**What must stay true**

- Postgres writes every change to its log anyway, before the change is safe. Following that log adds no step for the application.
- Readers get committed changes only. Changes to one row arrive in the order they were made, and no reader can be ahead of the database.
- Reading uses nothing up. Each reader has its own place, and a stopped one holds up neither the others nor the database.
- A reader that stopped carries on from its place and misses nothing, as long as the list is kept. Its copy is old, not wrong.

**Facts and numbers to keep.** One ordered list with a place in it for each reader: search has read 5 of 7 changes, the cache all 7; after two more, 7 and 9. Numbers may change, but on the ladder search must open an odd number behind, or it shows the right word.

**The object.** A round drum, the database, with a crank and a sign. A ladder of orange and white rungs grows out of its lid. Search and the cache hang on it side by side: two oval signs, "free" on one face, "pro" on the other.

**How it works.** Each rung is a change. One crank turns the database's sign and pushes out the next rung, never one without the other. The signs tumble down until the lid stops them. Each is as long as the gap between two rungs, so it can't skip one, and every rung turns it over once. A held sign rides up.

**What the reader does.** Button "Change the plan" turns the crank. Switch "Search is running" holds or frees its sign. What if search stops for a while? The others go on, and it comes down every rung it missed.

**How it opens.** Four rungs are out, and the database says "pro". Search is held three rungs up, at "free". The cache tips over the last rung by itself and lands on "pro".

**Sentences to start from**

- The database says pro. Search is 3 changes behind and still says free.
- Search also says free, but only by luck. It is 4 changes behind.
- Search has stopped. Every new change carries it one rung further up.
- Search is catching up. Each change that it missed turns it over once.
- Search and the cache have read every change. All three say pro.

**Its known weakness.** It follows one plan that only flips; a real entry holds the new value. Two lists became one: Debezium copies Postgres's log into Kafka, which later drops old changes.

**The other drawings of this post.** The drawing "Readers" goes, because the ladder shows the same and the reader does it. Keep the photo of the trading floor, which is the head of the post and its link preview. Keep the SQL with its marked line: SET plan = 'pro' is exactly one turn of the crank. A rough sketch of the ladder: (a sketch that was not kept)

**The text.** None has to change: "free", "pro", the cache, search and "how far it got" are all on the machine. One new sentence before it would help: "Here, every rung is a change to this person's plan. They cancel, come back, and cancel again."

## Directions from the design lead (they win where they differ from the above)

- This is the old wooden toy in which a little figure tumbles down a ladder, rung by rung, and turns over at each one. Look up in your mind how it works: a flat piece with an
  open slot at both ends hangs on a rung, falls over forward, and its other end catches the next rung. Make that movement real, unhurried (about 0.45 s a rung) and pleasant to watch.
- The drum at the foot is the database: round, sturdy, white, with a black crank and one sign on its front, "free" or "pro". Nothing else is printed on it but "database" if it needs that.
- The ladder has two lanes side by side with the same rungs going through both, so that both signs read the same list. Print "search" and "cache" where each lane ends below, or use two `names`.
  The newest change is the lowest rung. One turn of the crank flips the database's sign and pushes the whole ladder up by one rung.
- Which word a sign shows follows only from how many rungs it has come down: never set it any other way. Test that: after any presses, a sign that has read everything says the same as the database.
- The ladder has room for six or seven changes. Think about what happens when search is stopped for longer: the database never waits for it. The honest answer is that the list
  is only kept for so long: then the oldest change is gone, and search has to start over from a full copy. If that is too much for one toy, let search start running again by itself when it reaches the top. Never block the crank.
- Main button "Change the plan", and the Switch "Search is running".

# commit-log: a wedge that replays the log (built again with the shared kit)

This post already has a model that works, and its author likes the idea: `src/posts/commit-log.machine.ts`,
`.tsx`, `.machine.test.ts`. Its parts come from a binary file that another tool made. Build the same machine again
with the kit, in code (`build` instead of `url`), and make it look better. All 32 models will then share the same
letters, handles, edges and proportions, and the binary format can go.

**The lesson.** Write the change down first. After a crash, replay the list. What was never in the log is gone.

**What must stay**

- What it does: in front the log, six entries 1 to 6 in a row; behind it the data, six plates 1 to 6. A crash lets every plate fall that was only in memory. A black wedge slides under
  the log from the checkpoint to the right, lifts one entry after another, and each lifted entry pushes the plate behind it upright again. Entry 6 may be missing from the log: then nothing lifts plate 6, and the change is lost.
- The same rules, the same opening (4 and 5 being raised, 6 still down), the same sentences, controls, names and exports, and that the reader can drag the wedge. The simulation is good and tested: keep it, and change
  its numbers only where your shapes need it.

## Directions from the design lead

- What is weak now: it is crowded, the plates behind are half hidden by those in front, and you can't see how an entry pushes its plate up. The letters are in another typeface.
- Make the cause visible: a slim pusher from each entry to its plate, or a view from a little higher, or more room between the two rows, so that a reader sees: wedge lifts entry, entry raises plate.
- The entries of the log are pointed below, because the wedge has to get under them. Keep that, and make the wedge a handsome black piece with a knob that asks to be pushed.
- Orange are the changes that are only in memory and in the log (4, 5, 6), white is what the data files have already (1, 2, 3).
- "checkpoint" stands where the wedge starts, "log" and "data" name the two rows, "crash" belongs to its black lever. All big enough for a phone.
- Leave `commit-log.model.bin` where it is; it will be removed later. Don't import it any more.
- Nothing in the text of the post has to change.

# conflict-free-replicated-data-types: Butterfly with wet paint

**The lesson.** Copies can count apart and end up equal, because a merge only fills in what is missing: 4 and 6 make 7, not 10.

**What must stay true**

- Only machine A raises A's number, on its own copy. Any other copy's number for A is equal or behind, never ahead.
- A merge keeps the larger number in each place. It never adds two copies together, and never lowers a number.
- Merges can come in any order, late or twice. Once every copy has heard of the same counts, all are equal.
- Counting never waits for the other copy. Until they merge, totals can differ, and equal totals don't prove equal copies.

**Facts and numbers to keep.** Copy A knows 3 from A and 1 from B, so it says 4. Copy B knows 2 and 4, so it says 6. Merged, both hold 3 and 4 and say 7. Either side can count on alone, up to 5, and merge as often as you like.

**The object.** A wooden butterfly with hinged, warm white wings, on a stand with a lever and two buttons. Left is copy A, right copy B. Upper wings have five places for A's orange spots, lower wings for B's blue ones, filled from the body outward.

**How it works.** Closing the wings is the merge. Both sides have the same places, so wet paint prints each count where it belongs. Paint on paint is still one spot, so the longer row wins. Paint never comes off, so numbers only grow. Each button paints one wing: a machine adds only to its own number. Matching sides mean the copies agree.

**What the reader does.** Count at A and Count at B add a spot on that side only. Merge closes the wings. What if both count before they meet: do two 8s make 8, or 9?

**How it opens.** Wings open and uneven: 3 and 1 spots on the left, 2 and 4 on the right. They close once and open alike, with 7 on each side.

**Sentences to start from**

- Copy A says 4, copy B says 6. They agreed at 3, then both counted on.
- Together 4 and 6 made 7, not 10: three spots were on both sides already.
- Copy A says 8. Copy B still says 7, until the wings meet again.
- Both copies say 8, but not the same 8. Merged, they will say 9.
- The wings met again and nothing changed. Both copies still say 7.

**Its known weakness.** A real counter sends the number 3, not three marks, and only one way at a time. With two copies you never see old news arrive late.

**The other drawings of this post.** none

**The text.** One addition, after "The total is their sum.": "Below, each side of the butterfly is a copy. The upper wings show A's number as spots, the lower wings B's." Every other sentence stays, and is true of the wings as written.

## Directions from the design lead (they win where they differ from the above)

- Make it beautiful: this one can be the prettiest of all. A real butterfly's outline (large rounded upper wings, smaller lower ones), thin white wood, a slim body with two
  fine feelers, on a round foot with a short stem. No rectangular base.
- Open, the wings lie almost flat, lifted about 15 degrees, turned toward the reader so that all four are seen well. They close upward around the
  body like a real butterfly's, touch, and open again. Both sides move the same.
- Spots are round, slightly raised drops, five places on each wing in one curved row from the body outward, the same places mirrored. Orange on the upper
  wings (A's count), blue on the lower ones (B's). An empty place is a faint printed ring. A new spot grows in place in 0.25 s.
- "copy A" and "copy B" stand on the foot or on small plates in front, left and right, with the button that counts there.
- During a merge the spots appear on the other side at the moment the wings touch, so that you see them when they open.
- When a wing is full (5), its button does nothing more; the sentence says so. Better: after both are full and merged, "Start again" is offered by the main button.

# connection-pooling: Pounding bench

**The lesson.** A query keeps its connection until it is done, so a few copies of one slow query can shut out every quick one.

**What must stay true**

- A connection runs one query at a time and is free again only when that query is done, or stopped.
- The pool has a fixed size. A request that finds no free connection waits in the service, before it reaches the database.
- Waiting requests aren't tied to one connection. The first connection that comes back serves the next request in line.
- A bigger pool lets more queries run at once but makes none faster. Past the number of CPU cores, they slow each other down.

**Facts and numbers to keep.** Four connections, held by zero to four copies of the slow query, each at a different point of its work. Three quick lookups: they share what is left, and with all four held they wait in the service, outside the pool. It opens with all four held.

**The object.** A toy pounding bench: a plank on two legs with four holes. A long orange peg sticks in each, sunk to a different depth. Three short white pegs wait beside them. A black mallet marked CPU slides along a rod behind the holes.

**How it works.** Each hole is a connection. A peg, the query, fills its hole until it has been knocked all the way through, one line per blow, and friction holds it in between. A lookup needs a single tap, but first an empty hole. The one mallet, the CPU, slides from peg to peg, so more pegs get fewer blows each.

**What the reader does.** Slow query adds a long peg, Lookup a short one. Work, or pressing the mallet, gives every long peg one blow. How many slow queries fit before lookups must wait, and for how long?

**How it opens.** All four holes hold long pegs, the first almost through, and three short pegs wait. The mallet gives each long peg one blow, and still no hole is free.

**Sentences to start from**

- Slow queries hold all 4 connections. 3 lookups wait.
- One slow query is done. All 3 lookups got through on its connection.
- Slow queries hold 3 connections. Lookups get through on the last one.
- Slow queries hold all 4 connections. The next lookup has to wait.
- No slow query is running. All 4 connections are free.

**Its known weakness.** One mallet is one CPU core. Real servers have several, scans also wait for the disk, a scan is far more than six blows, and waiting lookups time out.

**The other drawings of this post.** None. This is the post's only drawing, and the bench replaces it. The photo of the bath at the top stays as it is: it is the author's own and isn't there to explain anything.

**The text.** None has to change. One sentence before the bench would help: "Here each hole is a connection, and the long pegs are all the same scan." The last paragraph then explains the mallet: a longer bench has more holes, but still one mallet.

## Directions from the design lead (they win where they differ from the above)

- The toy every child knows: a thick plank on two sturdy feet, four big holes in a row, pegs, and a mallet. Nothing else. Keep the proportions of the toy: chunky.
- Long orange pegs are the slow query, each with six fine rings around it, so that you see how far it is. White short pegs are lookups. They wait in front of the bench, on the desk, in a row.
- The mallet is black with a wooden-white handle or all black, large enough to look like a mallet, and hangs from or rides on a slim rod behind the holes. It strikes from above with a real
  swing: up, down, peg sinks by one ring, on to the next peg. A round of blows for four pegs takes under 2 s.
- A peg that is through drops out below and rolls or slides forward onto the desk, then it is gone (answered). As soon as a hole is free, the next one waiting hops in.
- "pool of 4 connections" may be printed on the front edge of the plank.
- Main button: the mallet's work, in the words of the post (for example "Work"). Second: add a slow query. Lookups arrive by themselves so that three are always waiting or served.

# consensus: Puck in a ring

**The lesson.** Once three of five machines have a write, only two missed it, and electing a leader without it takes three.

**What must stay true**

- Most means three of all five, with the leader and crashed machines counted, never most of those still up.
- No machine votes for one whose log is behind its own, so one that missed a safe write gets two votes at most.
- A write on one or two machines isn't always lost. It stays if one of them leads next.
- A crash erases no copy. But when a leader without an unsafe write takes over, machines that had it drop it too.

**Facts and numbers to keep.** An entry on 2 of 3 machines survives the leader's crash; on 1 of 3 it can be lost. Of five machines, A, B and C stored it, C, D and E elect the next leader, and C is in both groups.

**The object.** A board slopes down to the right. On it, five curved wall pieces, A to E, stand in a ring or sink into the floor. A flat orange puck, 98% as wide, lies inside. A black dial turns the ring. The low end says 'lost'.

**How it works.** A raised piece is a machine that has the write and refuses a leader without it. Turn the ring, and the machine at the low side tries to lead. The puck leans there. Like a clip on a pipe, the ring holds once more than half of it is up: three pieces always, two only by luck.

**What the reader does.** The dial lets another machine try to lead. A slider sets how many have the write, 1 to 5. After a loss, 'Write again'. What if the next leader is one that missed it?

**How it opens.** A, B and C are up, and the puck leans on C. By itself the ring turns one place. The gap comes low, and the puck slides in and sticks.

**Sentences to start from**

- C has the write, so C can lead, and nothing is lost.
- D missed the write. Only D and E would vote for D, and it takes 3 of 5.
- B leads and has the write. That was luck: C, D and E missed it.
- C, D and E missed the write, and elected C. The write is lost.

**Its known weakness.** Pieces rise in order: two with a space between them would also hold the puck, though two copies aren't safe. And one puck stands for all the copies.

**The other drawings of this post.** Both go. LeaderCrash becomes the slider: two or three machines had the write when the old leader crashed, now out of five. Overlap becomes the gap: it shows the two that missed the write, and a leader without it needs three. Beside the machine, either drawing would explain the same thing twice.

**The text.** 'Any two majorities share at least one server' becomes 'A leader needs three votes of five, and at most two servers can have missed a committed write.' Elsewhere 'entry' becomes 'write', the word in the idea and on the machine. The machine goes after that paragraph, in place of both drawings.

## Directions from the design lead (they win where they differ from the above)

- The board is round, like a tilted tray or a sundial on a wedge-shaped foot, and slopes toward the reader's right front, so that you see into the ring. Orange puck, large and thick. The five wall pieces are thick
  white arcs with a letter on top; one that is down is flush with the floor and its letter still readable.
- What matters must be obvious in the still: three pieces up hold the puck, there is a gap, and below the gap is the way out, with "lost" printed where the puck would end.
- Turning the ring takes about 0.8 s for one place. The puck always lies against the low side: it rolls or slides along inside with a little delay, knocks against the wall, and
  escapes only if the opening at the low side is wider than the puck. Simulate exactly that (circle in a ring with gaps), do not script the outcome.
- Main action: "Next leader" turns the ring by one place. A Choice or Slider: how many machines have the write (1 to 5). After a loss the main button becomes "Write again".
- Mark which machine tries to lead (the one at the low side), for example with a fixed small pointer at the edge marked "next leader".

# database-indexing: Jeweler's ring stick

**The lesson.** A table has one order. An index is a second list, in the order you search by, so a query can skip almost every row.

**What must stay true**

- The table stays in ID order. An index is a separate, smaller list in another order, and making one never moves a row.
- An index entry holds the value and the ID, not the row. Getting the row is a second lookup, by ID.
- Without an index, every row is read, even after a match, because another row could match too.
- An index isn't free or always quicker: every insert adds an entry to it, and a value most rows share is faster to scan for.

**Facts and numbers to keep.** Without the index every row is read, with it one (9 and 1 today). The index gives an ID, and the table is looked up by it. For the same 24 orders, measured: 1,000,000 rows read with no index, 20,087 by state, 886 by product, 24 by both.

**The object.** A tall white stick that widens toward its foot, marked with six numbers in mixed order. In an arc before it, six numbered pegs with flat tops, each a little thicker or thinner. An orange ring on a short black handle.

**How it works.** A ring falls until something is as wide as it is. The pegs are the rows, in ID order: too thick, it stays on top; too thin, it drops to the foot. The stick is the index: the same sizes in order, each with its peg's number. One drop finds the place, and the number says which peg.

**What the reader does.** A button brings another ring. A switch takes the stick away: what if nobody had put the sizes in order? The handle can also be dragged round the arc, to try any peg.

**How it opens.** The ring has just stopped on the stick, at 4. By itself it then goes straight to peg 4, drops, and stops halfway down: it fits.

**Sentences to start from**

- The ring stops at its size. The number there is 4.
- It fits person 4. The other 5 rows were skipped.
- No index: everyone has to try the ring on.
- It fits person 4, but it could fit others too. So all 6 rows were read.

**Its known weakness.** You can rule out the thinnest peg by eye, but MySQL can't see a row without reading it. A B-tree jumps to a value; it doesn't slide past smaller ones.

**The other drawings of this post.** RowsRead stays, flat, after the code. Its four counts are measured, and a toy with six pegs can't show a million. It proves a second point, that the columns you pick decide how much gets skipped, and one long bar over three slivers says that at a glance. Search goes: the machine takes its place.

**The text.** Swap names for ring sizes. Paragraph 1: 'finding ID 4 is quick. Finding who wears ring size 8 is not. The rows aren't sorted by size…' Paragraph 2: an index on `ring_size`, 'sorted by size, which holds each person's size and ID. MySQL finds size 8 in the index, gets ID 4…' Paragraph 3: 'nothing but `ring_size` and `id`'.

## Directions from the design lead (they win where they differ from the above)

- Lovely idea, so make it elegant: a tall, slim, smooth white ring stick on a round foot, like a jeweler's. Six thin lines around it, each with a number (the ID), in the order of size. Before it, on a curved low base,
  six white pegs in the order of their ID, 1 to 6, with the number in front of each. They differ in thickness just enough to be seen.
- The ring is orange, thick enough to see, held by a slim black handle like a bubble wand, so that it can be shown above a peg or the stick and let down.
- What a ring does follows only from the two widths: wider than the peg, it falls to the foot; narrower, it lies on top; the same, it slides down halfway and sits. On the stick it stops at its own line.
- With the index: one drop on the stick, then straight to the peg with that number: 1 row read. Without it: peg 1, 2, 3, 4, 5, 6, all of them, also after it has fitted once. The tries go quickly, about 0.45 s each.
- Main button: look for the next ring ("Find size 8", with the size in it or in the sentence). Three or four sizes in turn. Switch: "Index on size". Taking the index away lifts the stick off and out, or lays it down; the pegs stay as they are.
- Change the names in the first paragraphs to ring sizes, as the note says, and keep everything else in the text, also the code, as true as it was. The drawing `RowsRead` stays where it is, below the code; `Search` goes.

# distributed-transactions: Two railroad crossings

**The lesson.** Nobody commits until everyone has promised, and nobody can take a promise back, because somebody else may already have committed.

**What must stay true**

- Commit needs every vote, not most of them. One no, or one vote that never comes, aborts the transaction for everyone.
- A node that voted yes can neither commit nor abort on its own. It holds its locks until it learns the decision.
- There is one decision. A commit is saved before anyone hears of it, and it never changes, not even after a restart.
- Both nodes end the same way, but not at the same moment: one can have committed while the other still waits.

**Facts and numbers to keep.** Three endings. Both say yes: A goes from $800 to $750, B from $300 to $350. One says no: they keep $800 and $300. The coordinator stops after two yes votes: both wait, rows locked. No balance changes before both have voted.

**The object.** A wooden track with two road crossings, A and B. Each has a black gate in front and a sign with its balance behind. An orange engine starts at the right, held by two bolts. A small blue car wants to cross at A.

**How it works.** A lowered gate is a yes vote. It pulls its own bolt from the train's path, so one raised gate holds the train. The train is the decision, and can't roll back. A lowered gate goes up only when the train passes and turns its sign, or when the other gate can't go down. The car is another payment.

**What the reader does.** One button sends the next message: Ask both, Tell B, Tell A. What if you stop halfway? One switch brings the car. What if it comes before A promises, or after?

**How it opens.** The train is between the crossings: B is open at $350, A's gate is down at $800, the car waits. The train rolls on, and A opens at $750.

**Sentences to start from**

- B already has the $50. A promised, so its gate stays down until the train comes.
- Both gates are down: A and B promised. Nobody has committed yet.
- A can't lower its gate, so it says no. B's gate goes up, and nothing changed.
- The car has to wait. A promised, and only the train can lift its gate.
- The train passed both gates. A has $750, and B has $350.

**Its known weakness.** The train reaches B and then A, but a real coordinator tells both at once. A waiting node may also ask the other one what was decided.

**The other drawings of this post.** none

**The text.** None is wrong. Add one before the model, so that its parts have a meaning: "Here a lowered gate is a yes vote, the train is the decision, and the car is another payment that needs A's account." The paragraph after it then says what the reader has just seen.

## Directions from the design lead (they win where they differ from the above)

- Make the track a small oval or a stadium shape on a base of the same shape, so that the engine can go round behind and start again without being lifted. The straight in front has the two crossings: B to the right, A
  to the left. The engine drives from right to left in front.
- A short, friendly toy engine in orange: boiler, cab, chimney, three wheels a side. It is the decision to commit.
- Each crossing has one barrier that comes down like a real one, and one sign behind it with the letter and the balance ($800 or $750 for A, $300 or $350 for B). The sign turns over when the train passes. Print both faces.
- Barriers that are pressed or moved by the machine: white with orange or gray stripes are fine. Black only for what the reader presses.
- The blue car is another payment that needs A's account. It can stand before A's barrier (it waits: the row is locked) or on the crossing (then A can't lower its barrier: it votes no, B's barrier goes up again, nothing changed).
- Main button: the next message, with a changing text ("Ask both", "Tell B", "Tell A", "New payment") and `room`. One switch or second button: "Another payment" (the car).
- It opens between the crossings, exactly as described: B has its $50, A waits with its barrier down. That still picture is the heart of the post.

# durable-execution: Arm, coins and lids

**The lesson.** The next worker skips every step that was written down and repeats the one that wasn't, so a repeat must do no harm.

**What must stay true**

- The history outlives the worker. Everything else the worker knew is gone, so the next one starts the workflow from its beginning.
- A step that is written down never runs again. The next worker passes over it and uses its saved result.
- Doing a step comes first, writing it down second. A crash between the two makes that step run again, from its own start.
- A crash doesn't undo a charge. A key doesn't stop the second request either: the payment service recognizes it and charges only once.

**Facts and numbers to keep.** Three steps in order, written down one by one. Worker 1 crashes with two of three written; worker 2 does only the last. And the $50 charge: two workers charge it twice, or once when both send the same key (key 7).

**The object.** A curved white shelf with a glass cup under each of its three holes: order, charge, access. A black arm swings along it. Its front ring holds an orange coin, its back ring a lid with a check mark, its hub the worker's number.

**How it works.** A coin only falls into an open hole, and a lid closes it. The arm is the worker, the lids are the history. The coin is always in front, so a step is done before it is written down. A crash springs the arm back. With a key, the charge cup's floor rises until one coin fills it.

**What the reader does.** Work (or pull the arm): a coin drops, then a lid. Crash (or let go): the arm springs back. Switch: send a key. What if the worker crashes before the lid, or after it?

**How it opens.** The order has its lid. The card was just charged, but its hole is still open. Then the arm springs back by itself, and its number turns to 2.

**Sentences to start from**

- The card is charged, but the worker crashed before writing that down.
- Worker 2 skipped the order, but charged the card a second time.
- Worker 2 sent the same key, so the card was charged only once.
- The charge is written down, so no worker will charge the card again.
- Every step is written down once, but the card was charged twice.

**Its known weakness.** A lid keeps no result, and a real retry waits for a timeout. The arm fetches every coin from the start, while a healthy worker just goes on.

**The other drawings of this post.** One machine replaces both drawings, Resume and Charge: the lid on the order shows the first, the open hole and the switch show the second. The photo of the truck stays. A rough sketch of the arm runs, and reads at 342 pixels: (a sketch that was not kept) It still lacks a stop after each lid, for a crash there.

**The text.** No fact changes. Remove <Resume /> and put the machine where <Charge /> is, after the last paragraph. The step names become order, charge and access, which the first two paragraphs already tell. After "with the payment." one sentence could follow: "Crash the worker before it closes the lid, and see what the next one does."

## Directions from the design lead (they win where they differ from the above)

- The rough sketch named above runs. Keep its silhouette, a curved white counter with an arm that swings along it, and make everything larger, calmer and easier to read: three big holes, three glass cups below, thick coins.
- The arm is the hard part to understand. Make it one simple, strong black arm on a hub that shows the worker's number, with ONE ring at its end. The ring first brings the coin and drops it (the step is done),
  then, in a second movement, it closes the hole with a white lid that has a check mark (it is written down). If you find a clearer way to show "done first, written down after", take it.
- One press of "Work" does the next half: coin, or lid. So the reader can stop between the two, and "Crash" in that moment is the lesson. After a crash the arm springs back to its start, its number goes up by one,
  and the next worker swings past every hole that has a lid.
- Cups are glass, and the coins in them can be counted: two coins under "charge" are two charges of $50. Nothing ever takes a coin out again.
- With the key, the payment service keeps the second coin from counting: the cup for the charge is just as deep as one coin, so the second one finds it full and slides away to the side, or something as clear.
  The sentence says that the request was sent twice and the card charged once.
- This model replaces two drawings, so it may have three controls: "Work" (with a changing text and `room`), "Crash", and the Switch for the key. After the last step the same button starts a new order.
- Put it where <Charge /> is now, and remove <Resume />.

# embeddings: A rocking dish

**The lesson.** A search by meaning compares no words. Every sentence has a place, alike ones are neighbors, and the answer is what stands closest.

**What must stay true**

- One model places both the stored sentences and the question. The search then compares places and never looks at the words.
- Each sentence is embedded once and stays put. Only the question gets a new place.
- Something is always closest, even when nothing fits. Only its score shows how poor the match is.
- A real model (EmbeddingGemma) ranks a kitten above the sleeping cat, and hot chocolate above tea. Without those two, every answer on the dish holds.

**Facts and numbers to keep.** “A purring pet” finds “a sleeping cat”, and “a warm drink” finds “a cup of tea”. Three groups that nobody named. Two numbers instead of hundreds, set by hand. Nine sentences become six. “A ride to work” can go: a real model picks the bus, not the train.

**The object.** A round wooden dish rocks on its curved bottom inside a level hoop. Six figures stand around its edge: cat, puppy, latte, tea, train, bus. An orange weight rides on a hand that turns like a clock's. Rough working sketch: (a sketch that was not kept)

**How it works.** The weight is the question, and the hand takes it to where its meaning belongs. A stiff dish tips as one piece, so whatever stands beside the weight goes down with it. How far each figure drops follows its cosine similarity exactly. What sinks below the hoop is a match. The figures were placed once and stay put.

**What the reader does.** Search for “a purring pet”, “a warm drink”, “a café full of kittens” or “my tax return”, or turn the hand. What if a question is two things at once, or about nothing here?

**How it opens.** The weight has nearly reached the cat, and that side is already going down. It arrives, the dish rocks a little, and cat and puppy rest below the hoop.

**Sentences to start from**

- Closest to “a purring pet”: a sleeping cat. They share no word but “a”.
- Closest to “a warm drink”: a cup of tea. The milky latte is next.
- Half kittens, half coffee: the cat and the latte are equally close.
- Nothing here is about taxes. The dish hardly tips, and nothing sinks.
- Turned by hand, the question is now closest to the morning train.

**Its known weakness.** Two numbers replace hundreds, and a hand chose the places. The far side rises, as if a bus were the opposite of a cat. Really they are only unrelated.

**The other drawings of this post.** none

**The text.** Two. “Here is a tiny map, drawn by hand:” becomes “Here is a tiny space on a dish, placed by hand. Each figure is a sentence, and the weight is the search:”. The last sentence ends “often by cosine similarity. On the dish, that is how far a figure sinks.”

## Directions from the design lead (they win where they differ from the above)

- Start from the rough sketch named above if it helps, but shape everything anew and better.
- A shallow round dish on its curved bottom, inside a level ring that stands on three slim legs. The six figures stand around the rim and are charming, simple and instantly recognizable at 50 px: a sleeping cat (curled up),
  a puppy, a latte glass, a tea cup, a small train, a bus. Turned and cut from white and warm white wood, no faces with details. They are the stored sentences.
- The orange weight is the question, on a slim hand that turns around the middle. The hand's end or knob is black, so that a reader can take and turn it (`twist`).
- The tilt follows exactly from the weight's place. Then every figure's height is its cosine similarity: test that the order of heights is the order of the cosines.
- Choice: the questions in the note above, at most four, short. The weight goes the short way round, and the dish follows with a slow, heavy swing.
- A thin line or the ring itself shows "level": what sinks below it is a match. Print nothing on the figures. Up to three `names` if they are needed, else rely on the shapes and the sentence.

# failure-detectors: A shelf of bells

**The lesson.** Silence can't tell you whether a machine crashed or is only slow. You choose how long to wait, and pay for it either way.

**What must stay true**

- A watcher gets only heartbeats and silence. Until the next heartbeat arrives, a slow machine and a crashed one look exactly the same.
- Every heartbeat starts the wait again. Only the time since the last one counts.
- One timeout decides both: a shorter one notices a crash sooner and raises more false alarms. No length is free of both costs.
- Suspecting a machine doesn't stop it. It may still be running, and a later heartbeat shows that the watcher was wrong.

**Facts and numbers to keep.** Heartbeats every 100 ms, one that is 100 ms late, then none. The reader sets the wait, from 150 to 400 ms. At 150 ms the late heartbeat causes a false alarm. From 200 ms on, the crash is noticed exactly that long after the last heartbeat.

**The object.** Three bells stand on one shelf, each with a cord up into a hollow beam marked "network". The shelf, marked "suspected", slides down past a scale of 100 to 400 ms. A standing bell is silent. A hanging one shows its orange clapper.

**How it works.** Lowering the shelf is waiting. Each cord is as long as the time until that machine's next heartbeat: 100 or 200 ms. Where it ends, the shelf leaves the bell hanging, and it rings. A crashed machine's cord is tied to nothing, so its bell rides on. The slack is hidden in the beam, so standing bells look alike.

**What the reader does.** Pull the shelf or use the slider: what if I wait longer? A switch says whether the last machine crashed or is just very late. Until 350 ms it changes nothing you can see.

**How it opens.** The shelf is at 150 ms: one bell hangs, two stand. By itself it sinks to 250 ms, and the second bell is left hanging and rings.

**Sentences to start from**

- Two machines are suspected after 150 ms. One crashed, the other is only late.
- Only one is suspected after 300 ms, and it has crashed.
- Only one is suspected after 300 ms, but it is only late.
- Nobody is suspected after 400 ms. The last one was only very late.
- All three are suspected after 50 ms. No heartbeat comes that soon.

**Its known weakness.** It shows one wait for three machines that last spoke together. Real timers restart at every heartbeat. And 400 ms looks safe here, but heartbeats can always be later.

**The other drawings of this post.** none

**The text.** Nothing has to go. Add one sentence before the model, because Raft's follower watches one leader and the shelf watches three nodes: "Below, one node waits to hear from three others." After the trade, add: "Until a heartbeat arrives, a slow node and a crashed one look the same."

## Directions from the design lead (they win where they differ from the above)

- A slim standing frame like a small coat rack or a carillon: two posts on two feet, a rounded beam on top marked "network", and a shelf that slides down along both posts, marked "suspected".
- Three handsome bells, turned, with a loop at the top and a small orange clapper that shows only when the bell hangs free and swings. White or warm gray bells. The cords come out of holes in the beam and are taut only when a bell hangs;
  a standing bell's cord is taut too as far as you can see (the slack is up in the beam), so that all standing bells look the same. That sameness is the lesson.
- A scale from 0 to 400 ms on one post, with a small black handle on the shelf that shows the time and can be pulled down and up (`pull`).
- Controls: a Slider "Wait" (50 to 400 ms, steps of 50) and a Switch "The third one crashed". Below 350 ms the switch must change nothing that can be seen on the model, and the sentence may say so.
- A bell that is left hanging rings: it swings, the clapper too, for about 1.5 s. When the shelf goes up again, it lifts the bells it meets.
- It opens at 150 ms and sinks to 250 by itself.

# fanout: Toy sewing machine

**The lesson.** Every call makes the service below do all of its work again, so a call you don't need costs everything under it.

**What must stay true**

- Each call runs the whole service again and adds all of its reads. Calls are copies of work; they never split it.
- All the calls go to one and the same service, not to three different ones.
- Nothing happens below unless a call asks for it. No calls means no work for the service and its database.
- The service does the same work whether or not anyone uses its answer. It can't tell a needless call from a needed one.

**Facts and numbers to keep.** One request, 3 calls to the same service, 2 database reads for each call, 6 reads in all, and that the total follows when the reader changes the calls. From the second drawing: of 100 requests to the partner, 1 was needed.

**The object.** A small white sewing machine with an orange spool on top. The wheel with its crank has room for three black bumps. Below it, a bar with two needles hangs over a white ribbon with orange stitches. The arm reads "service", the bed "database".

**How it works.** One turn of the crank is one request. Each bump is a call: it presses the needle bar down once. Both needles sit on that bar, so every call makes both reads. The ribbon moves on even where a bump is missing, which leaves a gap. Real hand cranks also make about three stitches a turn.

**What the reader does.** Button "Send a request", or drag the crank: one turn. Choice "Calls for each request": 0 to 3 bumps. What if a request makes fewer calls, or none? The seam keeps the difference.

**How it opens.** Mid-turn. The second bump holds the needles down: four stitches so far, next to the six of the last request. By itself, the crank finishes its turn.

**Sentences to start from**

- This request has made 2 calls so far, and 4 database reads.
- One request made 3 calls, and they made 6 database reads.
- One request made 1 call, and it made 2 database reads.
- One request made no calls. The service below had nothing to do.
- The next request will make only 1 call.

**Its known weakness.** Calls run one after another, and nothing ever slows down. Real calls can overlap, and a cache can spare the database some repeats.

**The other drawings of this post.** Remove the second drawing, the 100 dots with one in orange. The sentence above it already says 99%, and the machine shows the fix: without bumps the crank turns and the ribbon stays bare. The last line of the post then joins that paragraph. Keep the photo.

**The text.** The idea line fits: crank on top, stitches below. In the story, say "calls" as the machine does: "each request made 2 or 3 calls", "99% of these calls". Ask the author about the 99%: it would leave 80 of 8,000, not 10. A rough test of the shape, readable on a phone: (a sketch that was not kept)

## Directions from the design lead (they win where they differ from the above)

- There is a rough model of the shape in the note above. Keep its silhouette, make it finer: the classic toy sewing machine with its waist, a rounded arm, a round wheel at the right end with a crank.
- The wheel's rim carries up to three black bumps; you must see a bump arrive and push the needle bar down through a small lever or follower. If the way from the wheel to the needles is hidden in the arm, let a slot in the arm show it.
- Two needles in one bar. Orange thread from the spool to the needles, orange stitches in the white ribbon: pairs, in groups of up to three, one group for each request, so that the seam is a record of the last three or four requests.
- "service" on the arm, "database" on the bed. The word "request" belongs to the crank.
- Main button "Send a request": one whole turn, about 2.4 s for three calls. Choice "Calls for each request": 0, 1, 2, 3.
- The ribbon moves on by the same length in every turn, also where a bump is missing.

# gossip-protocols: Shaker box for pairs

**The lesson.** Nobody plans who tells whom. Whoever has heard tells one other at random, so the number who know about doubles each round until everyone knows.

**What must stay true**

- Telling uses nothing up. The teller keeps the news, and whoever was told can tell others from then on.
- Each machine picks its peer at random. Any two can meet, nobody plans it, and nobody keeps a list of who knows.
- With one conversation per machine per round, the number who know can at most double. Later, more and more conversations are wasted.
- After the first exchange, the machine that started it can crash. One that comes back has to hear the news again, from any other.

**Facts and numbers to keep.** One machine knows at first, then 2, 4, 7, 13, 20: about double each round. Then it slows: 28, 32, 35, and 36 of 36 after nine. It opens at round 3. The box keeps that shape, for example 1, 2, 4, 8, 10, 12.

**The object.** A shallow box with a deep hinged lid. Its floor has six oval pockets, each just big enough for two pegs, and twelve white pegs stand in them. One that springs up shows an orange neck. The first to know has a black cap.

**How it works.** A pocket holds exactly two, so a machine talks to one other per round. Close the lid, shake, open: the mixing is hidden, chance picks the pairs, and any two can meet. In a pocket, a peg that is up trips its neighbor's spring. One that is down trips nobody. Pegs stay up, so telling costs nothing.

**What the reader does.** 'Gossip', or the lid, starts a round. A switch takes out the black-capped peg: what if the machine that started it crashes? The others still find out, and when it returns, they tell it.

**How it opens.** The third shake is over and the lid is open. 4 pegs are up, each beside one that is down. Those 4 spring up too: now 8 of 12.

**Sentences to start from**

- 4 of 12 machines know, and each is next to one that doesn't.
- 8 of 12 machines know after 3 rounds.
- The first machine is gone. 7 of the other 11 know, so the news goes on.
- The first machine is back and has heard nothing. The others all know.
- All 12 machines know after 5 rounds, and nobody planned who told whom.

**Its known weakness.** Everyone talks at the same moment, exactly once per round, about one piece of news. Real machines keep their own clocks, and some get called twice or not at all.

**The other drawings of this post.** none

**The text.** Second sentence: 'A machine picks another at random, the two share what they know, and both can pass it on.' Say 'machine' down to the model, not 'node'. Add below it: 'Twice as many machines need only one or two more rounds. After the first exchange, even the one that started it can crash.' Keep the rest.

## Directions from the design lead (they win where they differ from the above)

- The box: shallow, round corners, warm white, with a hinged lid that stands open behind it, seen from about 40 degrees above, so that all six oval pockets are seen at once. Two rows of three pockets.
- Pegs like simple game pieces with a round head. One that knows stands taller, with an orange neck that is plainly visible. One that doesn't stays low. The difference must be seen at once at the size of a phone.
- A round: the lid closes (0.4 s), the whole box is shaken left and right a few times (0.8 s, small quick moves), the lid opens. The pegs have new places. After a short moment, in each pocket with one up, the other springs up, one pocket
  after another in quick order.
- Which peg goes where comes from `dice`. Check that the usual visit needs 4 to 6 rounds for all 12, and that nobody can predict the pairs.
- Main button "Gossip" (or the word the post uses for a round), and pressing the lid does the same. After all 12 know, the button starts over with one that knows.
- A Switch takes the first machine out: a peg with a black cap that you can press or pull out of the box and put back in. Back again it knows nothing.

# interview-questions: Well with three wheels

**The lesson.** Start with the smallest design that works, and change it when more is asked. Each step up has a price, so don't pay it early.

**What must stay true**

- The job stays the same while the design changes: both Java versions of Top K have the same four methods.
- The small design is right while little is asked: with one request at a time, a map from tickets to owners is enough.
- The larger design also does the small job, at a price: every read updates the heap, and far-away claims wait longer.
- When more is asked, the old design fails however well it worked: a lock inside one server doesn't stop the others.

**Facts and numbers to keep.** There is no drawing and there are no numbers. What must survive is the list: links to Ticket Claim Service and Top K Recently Accessed Keys. It is made from every post marked as an interview question and sorted by title, so it grows by itself.

**The object.** A wooden well with a roof, and a bucket for up to three orange stones. On its axle sit three wheels, small to large. A cord with a black ring hangs from one of them, and a spring keeps every pull equally strong.

**How it works.** Stones are what is asked, the wheel is the design, pulls are its price. The same pull on a larger wheel lifts more stones, but not as far. Too small a wheel doesn't turn. Ring, wheels and bucket move. After each bucket comes a heavier one, as in an interview, and after the third a light one again.

**What the reader does.** Button: Pull. Choice: Small, Medium or Large wheel. What if more is asked? What if I use the large wheel from the start? Three buckets then take nine pulls instead of six.

**How it opens.** A catch holds two stones halfway up, with the cord on the medium wheel. By itself it pulls once more: they come out, and the next bucket holds three.

**Sentences to start from**

- Two stones are halfway up. The medium wheel needs one more pull.
- Three stones are too heavy for the medium wheel. The bucket won't move.
- Three stones came up in three pulls. Only the large wheel can lift them.
- One stone took three pulls with the large wheel. The small one needs one.
- One stone came up in one pull. The small wheel is enough.

**Its known weakness.** Changing a wheel is free here, as on a whiteboard. In production it can be the expensive part. And ticket 7 fails with a wrong answer, not with weight.

**The other drawings of this post.** The list is the only other thing on the page. Keep it as text links, above the machine: people come for it, and on a phone the machine would push it off the first screen. Show each question's description below its title, as on the writing page. Don't put questions on the well, because the list grows.

**The text.** The idea could carry the lesson: 'Small systems to design out loud. Start with the smallest design that works.' Below the list, add: 'A warm-up: get the bucket out of the well. A small wheel is enough, until the bucket gets heavier. Both questions go the same way.' Nothing else changes.

## Directions from the design lead (they win where they differ from the above)

- The list of questions stays first, as plain links. The well comes below it, with one or two short sentences.
- A small round well with a stone-like ring wall in warm white (simple blocks or one turned ring with fine grooves), two posts, a little pitched roof, an axle, and three wheels of clearly different size at the right end of the axle. A black ring hangs on a cord from the
  chosen wheel. The bucket on its rope holds one to three orange stones that you can count.
- The same pull: the ring always comes down by the same force. The spring can be left to the sentence, if a visible spring makes it hard to read. If the wheel is too small for the load, the ring jerks down a little, the axle doesn't turn, and it goes back.
- A larger wheel lifts more stones, but not as far with each pull. Keep the numbers in the note (pulls: 6 with the right wheel each time, 9 with the large one always).
- Buttons: "Pull", and a Choice for the wheel. The bucket that comes up tips its stones into a tray or onto the rim, and the next, heavier one goes down.
- Words of the sentences: about the design and what is asked, as in the lesson, with the well as the picture. For example: "The medium design is enough for two. Three are asked, and it doesn't move." Find a form that is natural.

# leader-election: Two three-legged stools

**The lesson.** A leader needs three of five votes, and each machine votes once per term. So two machines can never both win the same term.

**What must stay true**

- Each machine votes at most once per term, for the first candidate it accepts, and can't take it back. A new term, a new vote.
- Winning takes three of all five machines, counting those that are down. Having the most votes is not enough.
- A term has one leader or none: a split vote elects nobody. A cut-off leader may still think it leads, in an older term.
- Nothing but the votes keeps a second leader out: no central machine decides. A crashed leader comes back as a follower.

**Facts and numbers to keep.** Five machines, three votes to lead, and a candidate's own vote counts. A leads term 1 and crashes; C gets 3 of 5 and leads term 2. The crashed one returns as a follower. The new scales add a tie: two votes each, and nobody leads.

**The object.** A warm-white board: two round places joined by a narrow waist with five holes, one per machine. In each hole stands an orange leg: its vote. On each round place, A and B, lies a thick, near-black stool seat, upside down, with three holes.

**How it works.** Standing means having a majority. Legs hop into a seat; the third turns it over onto its feet, and it stands. When no leg is left, the other gets up on two and topples. A leg can be under one stool only, until the next term. Together the stools have six holes, and there are five legs.

**What the reader does.** Vote for A, Vote for B (or press that seat): the next leg hops there. Crash the leader (New term if nobody leads): all legs come back. Can both stand? What if votes split?

**How it opens.** A stands on three legs, B lies on its back with one, and one leg is left. That leg hops to B, which gets up and topples.

**Sentences to start from**

- Term 1: A has three votes and leads. B has one, and one vote is left.
- A has three of the five votes and leads. B has two, one short.
- Two votes each. Without the fifth vote, nobody leads this term.
- A crashed and is back as a follower. Term 2: everyone can vote again.
- Term 2: B has three of the five votes and leads. A has two, one short.

**Its known weakness.** Three is a coincidence: seven machines need four votes, a stool still three legs. A seat stops at three votes, and a crashed machine is back at once.

**The other drawings of this post.** The post has one visual. While I worked, a finished model with two scales took its place. It is true, but scripted: every election ends 4 to 0 for C or 2 to 2, and D never wins. If it stays, let readers give each vote. The stools, sketched in every state: (a sketch that was not kept)

**The text.** No sentence has to change. Two additions would help. Before the model: "Below, each leg is one machine's vote, and a stool needs three to stand." After it, because a reader can reach a tie: "If the votes split and nobody gets three, a new term starts." That is on page 6 of the Raft paper.

## Directions from the design lead (they win where they differ from the above)

- The post already has a finished model, two scales with votes as weights. Next to the first sixteen it is the weakest: small parts, a large empty board, and the reader can only watch. Replace it completely with the stools.
  It is still a good example of how the files are written. The old files are kept in `(a sketch that was not kept)`.
- The stools are the picture, so make them large and handsome: round, thick, slightly dished wooden seats, about a third of the picture's width each, and three sturdy round legs that stand a little outward.
  A big letter on the top of the seat, and the same letter on its underside, so that you can always read whose stool it is.
- The board is what the sketch shows: two round places joined by a narrow waist with five holes, like a dumbbell. Keep it slim. In each hole stands one orange leg: one machine and its one vote for this term.
- A seat lies upside down with its three holes open. A leg hops over in a small arc and lands in a hole. With the third leg the stool turns over onto its feet and stands: that one leads. A stool with two legs that tries to get up
  topples over softly and lies there: it has only two of five votes. No rule in the code says who wins: the number of legs under a seat does.
- Three legs are as many as fit. When one stool stands, two legs at most are left, so the other can never stand in the same term. Test exactly this with 300 random presses.
- A candidate votes for itself, so a new term begins with one leg in each seat, and three machines are asked. The reader decides: "Vote for A", "Vote for B" (the two buttons, and pressing a seat does the same).
- Then: when somebody leads, the first button becomes "Crash the leader"; when nobody can win any more, "New term". The legs come back to their holes, the term counts up. A crashed leader comes back as a follower, as the post says: in the next term it only votes.
  Think about how to show that simply: its machine has no stool of its own in that term, or it doesn't stand for election. If that needs too much, leave the crash out and offer "New term" only.
- Sentences say the term and the votes: "A has 3 of 5 votes and leads term 1. Only 1 vote is left for B." Right for one and for many.
- It opens with one stool standing on three legs, the other lying with one leg and the fifth leg just on its way: the lesson happens by itself, the second stool gets up on two legs and topples.
- The stool shows the majority of five by its three legs, and that is a coincidence of the number five. The sentence before or after the model can say "three of five", as the post already does. Change as little text as possible, this post is one of the author's favorites.

# llm-tool-calling: A robot's writing desk

**The lesson.** A model can only write a request. Your code does the work, or refuses, and what it writes back is all the model knows.

**What must stay true**

- The model never opens, runs or reads anything itself. It only writes text, and a program outside it does the work.
- After a request the model stops. It goes on only when your code sends the conversation back with a result added.
- Every request gets a result, even if that is an error or “no”. The model learns nothing else about what happened.
- A reply without a request in it is the answer, and the exchange ends there.

**Facts and numbers to keep.** Four messages in this order: the question about src/components, the orange request, three file names, and the answer “There are three files”. Between the request and the names, your code reads the folder. Only the request is orange.

**The object.** A small robot sits behind a desk. Its only hand is a pen. A sheet of paper lies on the desk, and under it is a drawer, “components”, with three files and a black knob on your side. One slide carries paper and drawer.

**How it works.** The pen reaches only the paper: the model can ask, but not open. Pull the knob, and the paper slides out from under the pen as the drawer opens: the model has to stop. Your code writes three names on the paper. Push, and the paper goes back while the drawer shuts. The model gets the names, never the files.

**What the reader does.** Pull the black knob, then push it back. A switch sets a peg that stops the slide before the files show. What if your code does nothing? What if it says no?

**How it opens.** The paper holds the question. The pen is finishing the orange line “list components”, then lifts and waits. The drawer is still shut.

**Sentences to start from**

- The model wrote “list components”. The drawer is still shut.
- Your code opened the drawer and wrote 3 names. The model hasn't seen them yet.
- The model has the paper back. It reads 3 names and answers: 3 files.
- The peg stops the drawer. Your code writes “no” on the paper instead.
- The model reads “no”. It never saw the files, so it can't tell you.

**Its known weakness.** It doesn't show how code reads the request and picks the tool: your hand does that. Tools that the provider runs itself, such as web search, are left out.

**The other drawings of this post.** The photo of the toolbox stays: its drawers lead into this one. The JSON stays: it shows what the orange line really looks like. The flat drawing goes, because the paper collects the same four messages. A rough sketch that reads at 340 pixels: (a sketch that was not kept), pictured in (a sketch that was not kept)

**The text.** “The orange message is a tool call” becomes “The orange line is a tool call”. After “add the file names to the conversation”, add “, which is the paper on the desk”. The idea and everything else can stay.

## Directions from the design lead (they win where they differ from the above)

- The sketch named above is the right picture. Make it larger, better proportioned and more finished: the robot sits behind a solid desk, the paper lies on the desk's slanted top, one deep drawer below it.
- The robot appears in two posts (/llm-tool-calling and /remote-workspace) and has to be the same character in both. Its head is a rounded block, about 30 wide, 22 high
  and 20 deep (scale as you need), with an inset face plate that has two round near-black eyes and nothing else, and a small round ear on each side. No antenna, no mouth, no hands with fingers.
  The body below a short neck is a rounded block, a bit narrower than the head. It is friendly because of its proportions (large head, eyes far apart and low), and because it tilts its head.
- Here the robot is white, because orange belongs to the one line it writes: its request. Its only hand is a black pen on a jointed arm, and it can reach only the paper. The names "the model" and "your code" stay, as DOM names.
- The words on the desk are the words of the JSON in the post: the orange line is "list_directory", and the drawer says "src/components". Print them in the code font (`mono: true`). The question at the top of the paper can be two gray lines, or a few words if they can be read on a phone.
- The three files are three thick white cards that stand in the drawer. The names on the paper can be three short black lines or real names ("Button.tsx"), whichever reads better on a phone.
- Paper and drawer are one slide with one black knob: you pull, the paper leaves the robot's reach, the drawer shows its files, "your code" writes. You push, and the paper is back. While it is out, the robot can only wait: its pen is lifted, and it looks at you.
- Main button: the next move of your code ("Open the drawer", "Send the names back", "Ask again"), with `room`. The Switch: "Your code says no" (a peg stops the slide). The robot then gets a "no" and never sees a file.
- The photo and the JSON stay. The flat drawing goes.

# mermaid-diagrams: Shadow theatre box

**The lesson.** You write what leads to what. Mermaid draws it once, and after that every reader needs only the picture, never Mermaid.

**What must stay true**

- The text says what leads to what. It never says where a box goes: Mermaid works out the rows and makes room.
- Mermaid runs in the author's Chrome, once for each changed text. On this site it never runs in a reader's browser.
- The picture is a finished file. It never follows the text by itself, and if a drawing fails, the old picture stays.
- Compressed, this picture is 4 KB. Drawing the same chart in a browser takes about 216 KB of Mermaid (version 11.14).

**Facts and numbers to keep.** The real flowchart, as 5 lines of text and as the SVG that Mermaid made from them: Push, Tests pass?, Deploy, Fix it, 4 arrows, the labels yes and no, and the loop back to Push. Also that Mermaid knows other kinds, as one sentence with its link.

**The object.** A white box with a black knob on its lid. On its front, three lines of text: A→B, B→C, B→D. Inside, four tied pieces hang from the lid. Beside it stands a lamp. Apart stands the page, a board that keeps shadows.

**How it works.** A cord is a line of text: it says what hangs below what, never where. The lid lifts the pieces out, and gravity sorts them into rows, which is Mermaid's work. One flash is the script's one run: the board glows where light hit it, so their shadow stays when the lid closes. Only another flash can change it.

**What the reader does.** Draw lifts the lid, flashes once and closes it. One choice turns a letter of the text: D comes after A, B or C. What if I change the text without drawing?

**How it opens.** The lid is up, the pieces hang still, and the lamp has just flashed. By itself, the lid sinks and hides them. Their picture stays on the page.

**Sentences to start from**

- One flash, and the page has its picture. The box can close.
- The box is closed. Readers get the picture and need nothing else.
- The text now puts D after C. The page still shows it after B.
- Nobody said where the pieces go. They find their own places.

**Its known weakness.** Mermaid calculates its rows; nothing really hangs. A line back to the top, as in the post's own chart, would need a loose cord. A real glowing board also fades.

**The other drawings of this post.** The flowchart's text and its SVG stay, above the machine. They are the subject, and that picture is the proof: it arrived as a plain file. The sequence diagram and its text go. They only say that other kinds exist, which the sentence with the link says too, and the post stays short.

**The text.** Before the machine, add: "The text only says what comes after what. Mermaid works out where everything goes." End the sentence about other kinds at its link. "Runs Mermaid once" becomes "runs Mermaid once for each change". One correction: the .mmd files are in src/diagrams, not "next to the post". The idea stays.

## Directions from the design lead (they win where they differ from the above)

- The object is a hanging mobile, like the ones over a child's bed, that lives in a box. Lifted out of the box, its pieces hang, swing and find their places by themselves, in rows. That is what Mermaid does with your text.
- Use the flowchart of the post itself: a round-cornered piece "Push", a diamond "Tests pass?" below it, and below that, left and right on a small bar, "Deploy" and "Fix it". The arrow back to "Push" can't hang, so leave it out and keep to the three lines
  `push --> tests`, `tests --> deploy`, `tests --> fix`, printed in the code font on the front of the box. That is the text you write.
- Try this instead of the lamp, it needs fewer parts: behind the box stands the page, a white board with round corners, hinged at its foot. When the pieces hang still, it tips forward against them once, and tips back with their picture printed on it, like a stamp or a rubbing.
  Then the lid sinks, and the pieces are gone into the box. The picture on the page stays. That is the whole lesson: after that, a reader needs only the page.
- The picture on the page looks like the post's flowchart: the same shapes with lines between them, in black with orange or gray, plainly legible. Print the words on the pieces and in the picture only if they can be read on a phone.
- Main button "Draw". The second control changes one line of the text (for example the Switch "One more step", a piece "Check it" below "Deploy"). Then the page still shows the old picture until somebody draws again: the sentence says so.
- The flowchart's text and its SVG stay above the machine, because they are the subject. The sequence diagram and its text go; the sentence about other kinds stays, with its link, and ends there.
- Correct the one thing that isn't true: the `.mmd` files are in `src/diagrams`. Check it, and the script's name, before you write it.

# multi-region-data: Map of compass needles

**The lesson.** The account decides which region does the work, not the place you ask from, because the other copies may be behind.

**What must stay true**

- The nearest region depends on where you are. The home region depends on the account, and stays the same wherever its people are.
- Every region has a copy, but only the home takes changes for the account. The other copies follow, and can be behind.
- A region that is behind still answers and looks healthy. It just answers with old data.
- When the home is down, everyone on the account moves to the same region at once, and it needs every change first.

**Facts and numbers to keep.** The real map with Oregon, Texas and Virginia, the person in Seattle, the versions (Oregon 18, Texas 19, Virginia 19), and the three situations with their names: nearest region, home region, and the home is down. The photo of the cut cable stays as well.

**The object.** A wooden map of the United States. Compass needles on pins stand in Seattle, Denver and Chicago: three people sharing one account. Three round plates say OR 18, TX 19 and VA 19: each region and its version. One orange magnet stands on Texas.

**How it works.** A needle can't choose: it turns to the nearest magnet. With a magnet on every plate, each person asks the nearest region. With one magnet, the account's home, all three point there. When Texas goes down, its black plate sinks into the map, the magnet moves to Virginia, and the needles follow it all the way.

**What the reader does.** Choice: nearest region or home region. Switch: Texas is down. What if the home fails? All move together. And if everyone asks the nearest? Denver lands in Oregon, back on version 18.

**How it opens.** One magnet, on Texas, and all three needles point to it, even Seattle's beside Oregon. Then Texas goes down, the magnet moves to Virginia, and the needles follow.

**Sentences to start from**

- This account lives in Texas, so everyone asks there, even Seattle.
- Texas is down. Everyone turned to Virginia, which has version 19 too.
- Everyone asks the nearest region. Seattle gets version 18, the others 19.
- Texas is down. Denver now asks Oregon, and goes back from version 19 to 18.

**Its known weakness.** Requests really enter at a nearby edge and are passed on, which costs time. And Oregon stays one version behind here, where a real copy catches up in seconds.

**The other drawings of this post.** One drawing, and the model replaces it in all three situations. The photo of the cut cable stays. The home moves from Virginia to Texas, because an outage there sends Denver to its next nearest region, Oregon, which is behind. Denver has to stand at its true place, nearer to Texas. A rough version that runs: (a sketch that was not kept)

**The text.** Two. The line before the drawing becomes "There is more than one way to decide which of them should answer a request. Here, three people share one account:". And "one in New York in Virginia" becomes "one in Chicago in Virginia", because New York's needle would point almost the same way for Texas and Virginia.

## Directions from the design lead (they win where they differ from the above)

- There is a rough version that runs, named above. The map is right: one thick, well-cut wooden outline of the United States, tilted toward the reader. No rectangular base below it, only a slim foot or none.
- The compass needles are the heroes, so make them much larger: about a seventh of the map's width, slim, orange tip and white or gray tail, each on a fine pin over a round white dial that lies on the map. They must read as compass needles on a phone.
- The home region has a strong horseshoe magnet in the kit's orange, large enough to be recognized, standing on its plate. If needles and magnet are both orange, make sure that one of them wins. Perhaps the needles are black and white, and only the magnet is orange.
- The plates are thick round discs, one for each region, with the version on them: 18, 19, 19. The region's name is printed on the map beside each: "Oregon", "Texas", "Virginia". The three people are DOM names: "Seattle", "Denver", "Chicago". Check the three names on a phone.
- A needle turns toward the nearest magnet by its own swing (`Swing`): it overshoots and settles, as a real one does. Compute the nearest one from the true places of the cities, don't write it down.
- Choice: "Nearest region" and "Home region" (the post's words). Switch: "Texas is down": its plate sinks into the map and the magnet goes away. With the home region, the magnet is then set down on Virginia. Why not Oregon: it is behind. The sentence says it.
- Two sentences of the text change, as the note says (the home is Texas here). The three sections and the photo stay.

# n-plus-one-sql-query: One-tooth rake

**The lesson.** A trip takes nearly as long for one row as for ten, so ask for all ten in one query.

**What must stay true**

- The loop waits for each answer before it asks again, so trips never overlap and their times add up to 250 ms.
- One trip for all ten orders takes a little longer than a trip for one: 35 ms, not 25 and never 250.
- Both ways bring the same ten orders, found by ID. Nothing that wasn't on the list comes along, and the database keeps its rows.
- An order is there only when its trip is back. All at once, nothing arrives before 35 ms, so the first order comes later.

**Facts and numbers to keep.** Ten trips of 25 ms, one after the other, are 250 ms. One trip for all ten takes 35 ms. The same ten orders arrive both times, and both waits are on one scale. Each trip goes from the app to the database and back.

**The object.** A wooden board. Far edge, the database: ten orange discs, two white. Near edge, the app: a dent for each order ID. Between them a black rake, narrow with one tooth or wide with ten. A pointer on a ruler, 0 to 250 ms.

**How it works.** A disc only comes along if a tooth is behind it. A tooth is one order ID in the query, and the white discs have none. The rake goes all the way there and back before it can go again: 25 ms with one disc, 35 with ten dragging on it. A spring then lifts a new disc into place.

**What the reader does.** Ask the database, by button or by pulling the rake, and Start again at the end. Choice: one order in each query, or all ten. What if the rake had ten teeth?

**How it opens.** Three discs lie in their dents. The rake is halfway back, pulling the fourth with its one tooth. It finishes that pull, and the pointer stops at 100 ms.

**Sentences to start from**

- The app has 3 of 10 orders after 3 trips. The fourth is on its way.
- The app has 4 of 10 orders after 4 trips: 100 ms.
- All 10 orders took 10 trips: 250 ms.
- All 10 orders took 1 trip: 35 ms.
- The app has ten order IDs, but no orders yet.

**Its known weakness.** Several connections could make trips side by side, but there is one rake. Ten discs slow it by their drag, while a real query has more to read and send.

**The other drawings of this post.** The post has one drawing, Trips, and the model replaces it. The photo of the file drawer stays above the text. Both code blocks stay as they are: their marked lines are the rake that goes ten times with one tooth, and the one that goes once with ten.

**The text.** Nothing has to go. Before the model, after "a larger query for all ten orders takes 35 ms", add one sentence: "Here a trip is one pull of the rake, and a tooth is one order ID." Optional, above the first code block: "The slow version is a rake with one tooth. Its query is inside the loop:"

## Directions from the design lead (they win where they differ from the above)

- Nothing to start from but the idea, and it is a good one: a rake has as many teeth as the query has order IDs. Make the rake a beautiful, plain wooden garden rake in small: a long slim handle, a straight head, thick rounded teeth. Black is the part you hold.
- The board is a shallow sand tray or a smooth board with a raised rim, longer than wide, that leans toward the reader. At the far end "database", at the near end "app" with ten round dents in a row, one for each order ID. Ten orange discs lie at the far end in one row, each exactly opposite its dent,
  and two white ones between or beside them, which no tooth ever fetches.
- With one tooth, the rake goes there and back ten times, one disc each time. With ten teeth it goes once and brings all ten, a bit slower, because ten discs drag. It lifts on the way there and lowers behind the discs, like a real rake.
- The time is a ruler along the side of the board, 0 to 250 ms, with a pointer that moves only while a trip is under way. Both ways run on the same clock: 250 ms take about 5 s, 35 ms about 0.7 s. When it is done, the pointer stands at 250 or 35.
- One press of the main button gets all ten orders ("Get the orders"), one trip after the other, and when they are there, the same button puts them back and starts again. Choice: "One in each query" and "All ten in one query".
- It opens with three orders in their dents and the rake on its way back with the fourth, and finishes that one trip by itself. Then the button continues from there.
- The post keeps its photo and both code blocks. One sentence before the model explains the tooth and the trip, as the note says.

# optimistic-locking: Nesting rings

**The lesson.** A save only counts if the order is still the one you read. If someone saved first, read it again and redo your change.

**What must stay true**

- Nothing is locked between the read and the save. Both steps can hold a copy of version 7 at once.
- A save writes the whole order, so an old copy erases what others added, even in a field that it never touched.
- Checking the version and moving it on by one happen together. Of two saves made from version 7, only one can work.
- A refused save changes nothing, and never works later. Only a fresh read helps, with the change made again on top of it.

**Facts and numbers to keep.** Two steps read version 7. One saves the receipt, so the order is version 8. Unchecked, the other's save erases the receipt. Checked, it is refused, reads version 8, and saves both as version 9. Orange is the receipt, blue the plan. The switch: Check the version.

**The object.** A wooden post, marked 7, is the order. On each side stands a step's copy: a thick wooden ring marked 7, with a hole just wide enough. Each piece has two stripes: orange for the receipt, blue for the plan, gray if missing.

**How it works.** Size is the version. A ring marked 7 only goes over a 7: the check. It sinks with half a turn, and its back says 8: the next version. It covers every stripe under it: a save replaces the whole order. An older ring stays crooked on top. Unchecked, the numbers face away, and it pushes the newer ring off.

**What the reader does.** Buttons: Step 1 saves, Step 2 saves, in any order. A refused one becomes Read again. Switch: Check the version. What if the other is first? What if nobody checks?

**How it opens.** Step 1 has saved: the order is an 8 with an orange stripe. Step 2's ring, a 7, sits crooked on top. It hops, lands and rocks once more.

**Sentences to start from**

- Both steps have a copy of version 7. Nothing is locked.
- Step 2's copy is of version 7, but the order is at 8. Nothing was saved.
- Step 2 read version 8, with the receipt, and added its plan again.
- Step 2 saved. The order is at version 9, with the receipt and the plan.
- Nobody checked, so step 2 saved its old copy. The receipt is gone.

**Its known weakness.** The older rings stay inside, while an update replaces the row. Versions can grow past three sizes. Steps that each wrote only their own field would lose nothing.

**The other drawings of this post.** The rings replace the only drawing, Race. Keep the photo, and the SQL with lines 4 and 6 marked: one ring is both lines. Its hole is line 6, and its outer size is line 4. Rough sketches of the five moments: (a sketch that was not kept) and beside it.

**The text.** No sentence has to change, but the model moves down, from below "overwrites the first with old data" to below "read the order again and redo its change". It opens with the check on, so the reader must know what a version is first.

## Directions from the design lead (they win where they differ from the above)

- The sketches named above show the right object: thick white rings that fit over each other, on a round post in the middle of a small base. A 7 that sits crooked on an 8 explains the whole post in one look. Keep exactly that as the opening.
- Large numbers, printed around the ring's wall (`bend`), facing the reader. Two broad stripes below the number: orange for the receipt, blue for the plan, gray where that part is missing.
- Each step has its place, left and right of the post, with its black button and "step 1" or "step 2" printed there. In its place lies the copy it has read.
- A ring that fits goes down with half a turn, slowly, as if it had a thread, and shows its other side with the next number. A ring that doesn't fit lands crooked, rocks once, and lies there until its step reads again.
- Without the check: the numbers don't matter. Step 2's old ring is pressed down over the post, and the newer ring with the receipt pops off and rolls aside on the desk, where it comes to rest with its orange stripe in view. That picture is as important as the first.
- Think about what is inside: a wider ring covers the narrower one below. When all three sizes are used up (version 9), the main button offers a new order that starts at 7 again.
- Controls: one Button for each step ("Step 1 saves", "Step 2 saves"; the one that was refused becomes "Step 2 reads again"), with `room`, and the Switch "Check the version". Three are right here.
- The model stands below the paragraph "If one row changed, …", as the note says.

# really-good-software: Fish in a stream

**The lesson.** Good tools ask for little: Tab types whatever is certain, and you type only the letters that decide.

**What must stay true**

- When several names fit, Tab types the part they share and stops there. When one fits, it types all of it.
- In fish a second Tab picks from a menu. So at a fork the model's Tab must rest until a letter is chosen.
- fzf needs every letter you type, in that order. Gaps are fine, but one wrong letter finds nothing.
- A script's list only names its packages. uv fetches them. Without the list, the script stops where they aren't installed.

**Facts and numbers to keep.** The list itself: twelve tools with their real icons, names and links, and a sentence or two about each. Eleven are in use, and jj is only watched. LazyGit took away about 80% of the keystrokes.

**The object.** A wooden board with a carved stream that forks twice, and an orange fish in it. Each stretch of water has its word: feature-, search, log, in, out. A black flap stands in each fork. A black key says tab.

**How it works.** Tab pushes the fish, and a push only works where there is one way to go. At a fork, the flap points upstream and stops the fish by its nose. A letter swings the flap across the arm that no longer fits. One way is left, so the next push runs on to the next fork.

**What the reader does.** Tab, and the two letters that fit at this fork: s or l, then i or o. How far does Tab get by itself, and how few keys reach feature-logout?

**How it opens.** The fish is on its way along feature-. The push of the last Tab carries it to the first flap, where it stops with a small bump.

**Sentences to start from**

- Tab got as far as feature- and stopped: search, login and logout all fit.
- l rules out search, so Tab can go on.
- Tab got as far as log and stopped again: login and logout both fit.
- Only logout is left. Tab can type the rest.
- feature-logout has 14 characters. You pressed 6 keys.

**Its known weakness.** Real fish also opens a menu at a fork, and a second Tab picks its first name. With more names than three, the forks come closer together.

**The other drawings of this post.** Keep all twelve icons flat: they are the tools' own logos, so 3D copies would only decorate. Put the model right after the fish entry, at full width, with the rest of the list below it. fzf.png needs cleaning: a pale gray box shows around it. My rough working sketch: (a sketch that was not kept)

**The text.** None has to change. Add one after the sentence about fish: "Tab types everything up to the next choice, and you type the letter that decides." The fish page that the post already links to backs this up.

## Directions from the design lead (they win where they differ from the above)

- The sketch named above runs. Its idea is lovely, its look is still flat: make the stream really carved, as a deep smooth channel with round walls in a thick wooden board that has the outline of a rounded stone or a leaf, not of a rectangle. The channel widens a little at each fork.
- The fish is a small, plump, unmistakable wooden fish, orange, large enough to be the first thing you see. It wiggles once when it is pushed, and follows the middle of the stream round every bend, nose first.
- The words lie printed beside the water, large: "feature-", "search", "log", "in", "out". Read along the way they make the names feature-search, feature-login, feature-logout.
- At each fork stands a black flap on a pin. Two letters are possible there: press one, and the flap swings over and shuts the arm that no longer fits. The letters are black keys that belong to the fork, "s" and "l", then "i" and "o".
- "Tab" is the main button and a black key on the board. It pushes the fish as far as only one way is open, and there the flap stops it with a small bump. A letter is one more button beside it, or a Choice with two letters that changes with the fork.
- When the fish has arrived, it may jump back to the spring in a small arc, and the count of keys starts again.
- Put the model after the entry for fish, at the full width of the column, and leave the list as it is. The list component is shared: don't change it. If a figure can't stand inside <Software>, close it before and open it again after.

# reconciliation: Crooked picture and level

**The lesson.** Compare with data you trust, and send the right value, not the difference. If that repair arrives twice, the second changes nothing.

**What must stay true**

- The job reads every record in both copies and repairs only those that differ. A record that is right must not move.
- A repair goes one way and never changes the data you trust. Comparing can't tell which copy is right: that was decided before.
- “Set it to 31” ends at 31 from any value, however often it arrives. “Add 18” is right once, and only from 13.
- The same repair can come twice: delivered again, or sent by a run that still saw 13. A run that sees 31 sends nothing.

**Facts and numbers to keep.** Five records, and only the third is wrong: 13 in the live database, 31 in the data you trust. Only that one is repaired, and then both copies match. The other values, 12, 7, 4 and 18, carry nothing and can go.

**The object.** A small warm-white wall with five framed landscapes on strings. One, in an orange frame, hangs crooked from a black knob marked 13, 31 and 49. Below them a level, marked data you trust, slides up two rods. Working sketch: (a sketch that was not kept)

**How it works.** Against a straight edge, a picture can only hang one way. The level is the data you trust: it rises under all five, meets the crooked one first, and turns it until it is straight. Pushing again moves nothing. The knob tilts the picture by 18 more per click, however it hangs, so a second click is too many.

**What the reader does.** Button: Set it to 31 pushes the level up. Button: Add 18 clicks the knob, and becomes Reset at 49. What if the repair arrives twice? Press the same button again.

**How it opens.** The level has come up and touches only the low corner of the crooked picture. By itself it pushes on until that one hangs straight, and sinks back.

**Sentences to start from**

- One record says 13. The data you trust says 31.
- The record says 31 now. The other four were right, so they didn't change.
- The same repair came again. The record already said 31, so nothing changed.
- 13 and 18 make 31. That is right, if the repair comes only once.
- Another 18 made it 49. The repair came once too often.

**Its known weakness.** The level compares and repairs in one move. In production a repair arrives later, and a late “set it to 31” can undo a newer change.

**The other drawings of this post.** Loop, the four curved arrows: drop it. The two paragraphs above it already name the same four steps in the same order, with links, and a second picture would weaken the wall. Its promise, that the next run finds nothing, can be tried on the wall: push the level again, and nothing moves.

**The text.** No sentence has to change. Move the model below the paragraph on idempotency, because its two buttons quote it. One addition there, to explain the pictures: “It is like a crooked picture. Hold a level against it twice, and it is straight. Nudge it twice, and it is crooked the other way.”

## Directions from the design lead (they win where they differ from the above)

- The sketch named above runs and its idea is excellent: a crooked picture, and a level that sets it straight. Keep it, and make it a small piece of wall you would like to look at: a slim upright panel with a narrow foot, five framed pictures in a row with some variety in their widths,
  tiny simple landscapes (a hill, a sun, a tree) in white and grays. Only the crooked one has an orange frame.
- The level is a real spirit level: a long, slim, white bar with a small glass tube and a bubble in it, on two rods, with a black handle at its middle or end. "data you trust" is printed on it. It rises under all five at once and touches only the picture that hangs too low on one side.
- The picture's angle is its number: 13 hangs crooked to one side, 31 is straight, 49 is just as crooked to the other side. The knob above it has a pointer and those three numbers in large print. The picture turns because the level pushes its low corner: compute the angle from the level's height.
- Two buttons of equal weight: "Set it to 31" (the level comes up and goes down again) and "Add 18" (the knob clicks on by one). At 49 "Add 18" becomes "Start again". Both can be pressed on the model too: the level's handle, and the knob.
- Setting it to 31 has to work from 13 and from 49, and to change nothing at 31. The other four pictures never move: test it.
- The model goes below the paragraph about idempotency. The four curved arrows (<Loop />) go. Add the comparison with the crooked picture as the note says, in one or two short sentences.

# remote-workspace: Robot under a lid

**The lesson.** The work stays on a machine that's awake at home. Your phone only carries the talk, so you can hang up and call back.

**What must stay true**

- Files, terminals and commands stay on the machine at home. The phone sends messages and approvals, and shows what comes back.
- Hanging up stops nothing. The session lives on the machine, and you find it there, further along, when you call back.
- If that machine sleeps, the work stops and neither way reaches it. A laptop normally sleeps when you shut it.
- The two ways are separate: ChatGPT Desktop goes through a relay in the cloud, Rex goes over your own Tailscale network.

**Facts and numbers to keep.** One phone, one robot, and two ways between them: ChatGPT Desktop through a cloud above, Rex over Tailscale through a tunnel below. The robot sits on a machine that stays on. The only number is two: two ways.

**The object.** A toy laptop with a deep lid. Inside, a robot on a spring types, and six pegs in the lid show its steps. A cord runs from each ear to a phone-shaped handle: one over a cloud, one through a pipe.

**How it works.** Shutting the lid is sleep. It folds the robot flat, as a music box folds its dancer: the hands stop, and both cords are drawn in, so neither phone can be pulled. With the lid up, a pull is a call and only tilts its head. The case drives the hands, so they go on when you let go.

**What the reader does.** Two buttons, ChatGPT Desktop and Rex, each pull one cord. A switch holds the lid up. What if I hang up, use the other app, or shut the laptop and go?

**How it opens.** Nobody is calling, and three of six pegs are orange. The robot types on by itself until the last peg turns.

**Sentences to start from**

- Nobody is calling. The robot goes on working: 3 of 6 steps are done.
- You called over the cloud. The robot looks up: 4 of 6 steps are done.
- You called through the tunnel. The same robot looks up: 5 of 6 are done.
- The lid is shut, like a laptop's. Work stands still, and no call gets through.
- All 6 steps are done. The robot waits for your next call.

**Its known weakness.** A laptop can be kept awake with its lid shut. Each app has its own sessions. The robot also stops without internet, or when it has a question.

**The other drawings of this post.** none

**The text.** Both sentences can stay, colon included, because the model carries both names. Add one line after "connect from your phone." so the lesson is in the prose too: "Hang up, and the robot goes on working. Shut a laptop, and it sleeps, robot and all. A Mac mini has no lid." Rough sketch: (a sketch that was not kept)

## Directions from the design lead (they win where they differ from the above)

- Two rough versions, a case and a box, are in the folder of the sketch named above. The case with the keyboard is right: a toy laptop, a robot that types, and two phones on cords. Make it one object: a compact base, everything closer together, the robot large in the middle.
- The robot appears in two posts (/llm-tool-calling and /remote-workspace) and has to be the same character in both. Its head is a rounded block, about 30 wide, 22 high
  and 20 deep (scale as you need), with an inset face plate that has two round near-black eyes and nothing else, and a small round ear on each side. No antenna, no mouth, no hands with fingers.
  The body below a short neck is a rounded block, a bit narrower than the head. It is friendly because of its proportions (large head, eyes far apart and low), and because it tilts its head.
- Here the robot is orange, because it is what you follow: it goes on typing whether you call or not. It leans to the side of the cord that is pulled, tilts its head as if it listened, and types on.
- The two ways: on the left a phone hangs on a cord that runs over a pulley shaped like a small cloud, on a slim post ("ChatGPT Desktop"). On the right a second phone lies at the end of a cord that comes out of a pipe ("Rex"). The two names are DOM names. This is the only cloud on the site, because here it does something.
- Six round pegs in the lid turn orange one after another as the work goes on, about one every 2.5 s, whether somebody calls or not. After the sixth the robot rests its hands and waits; the next call gives it new work and the pegs start again.
- Shutting the lid folds the robot down out of sight (the lid is deep, and the robot sits on a spring or a hinge). Nothing goes on, no cord can be pulled, and the pegs stay where they were when it opens again.
- Buttons "ChatGPT Desktop" and "Rex": each one is a call. Switch: "The lid is open". On the model you can pull a phone and press the lid.
- The machine has to come to rest: the typing stops with the sixth peg.
- Both sentences of the post stay. Add the one line from the note, so that the lesson is in the text too, but leave out what the author hasn't said about their own machine.

# replication: marbles on a sloping rail (built again with the shared kit)

This post already has a model that works, and its author likes the idea: `src/posts/replication.machine.ts`,
`.tsx`, `.machine.test.ts`. Its parts come from a binary file that another tool made. Build the same machine again
with the kit, in code (`build` instead of `url`), and make it look better. All 32 models will then share the same
letters, handles, edges and proportions, and the binary format can go.

**The lesson.** A copy can be a few writes behind the original. The delay builds up in two places: on the way, and waiting to be applied.

**What must stay**

- What it does: every write lets two marbles go, one into the primary's column and one along the rail to the replica, which waits
  at the network and then until it is applied. The same rules, the same opening, the same sentences, the same three controls and names, the same exports. The
  simulation is good and tested: keep it, and change its numbers only where your shapes need it.
- Its silhouette: a long rail on top, sloping gently to the right, and two columns with a slot in front in which you can count orange marbles, numbered 1 to 6, "primary" and "replica".

## Directions from the design lead

- What is weak now: heavy black arms that cover the marbles, a post that looks like a leftover, columns with crude cuts at the top, a rail that looks like two trays pushed together, letters in another typeface,
  and a network barrier that comes down in front of a marble instead of behind it.
- Make it one elegant thing: a slim rail with a groove for each lane, two white columns of the same height with a clean rounded slot, feet or a narrow base, and everything
  carried by something. The marbles are the stars: large, orange, never hidden while they wait.
- "write" and "apply" are small gates: a black lever (the kit's, with its ball) that tips and lets exactly one marble (or one pair) pass. "network" is a black gate that swings up and stays up. When it comes down with marbles
  passing, it waits until there is a gap, as now.
- It should read from left to right: write, primary, network, replica. The gap between the two columns in height is the lag: make that comparison effortless.
- Leave `replication.model.bin` where it is; it will be removed later. Don't import it any more.
- Nothing in the text of the post has to change.

# sharding-versus-partitioning: Hot-air balloons

**The lesson.** The key decides how many parts a query reads. Partitions share one machine; shards each have their own, so only shards add capacity.

**What must stay true**

- Partitions share one machine's disks, memory and processors. Dividing a table adds no capacity, but one machine isn't overloaded just because it holds every partition.
- A query that names the key reads one part. One that doesn't reads all of them. This is the same for partitions and shards.
- A query without the key is allowed, and costs more. A lock that stays shut without its key would teach the opposite.
- Without the key, every shard works on every query, so adding shards doesn't make such queries cheaper. Cash App saw this on Vitess.

**Facts and numbers to keep.** One database with 3 partitions beside 3 databases with 1 shard each. A query that names the key reads 1 of 3, and one that doesn't reads 3 of 3, the same for both designs. The switch "The query names the key", on at first.

**The object.** Four equal wooden balloons slide on spring poles, and each hangs lower the more its basket carries. The first carries three boxes, A, B and C: the partitions. The others carry one such box each: the shards. Small pegs stand in the boxes.

**How it works.** A balloon is a machine and lifts only so much. Walls between boxes in one basket add no lift, but another balloon does. A query puts a peg in every box it has to read: one with the key, three without. One balloon carries every peg, or each shard carries only its own. The newest pegs are orange.

**What the reader does.** Button: send a query, to both designs at once. Switch: the query names the key. How many queries fit before the single balloon touches the ground? Six with the key, two without.

**How it opens.** Three queries are running: the single balloon hangs low with three pegs, and the shards float with one each. A fourth query then puts a peg in both C boxes.

**Sentences to start from**

- The query names the key, so it reads 1 of 3 partitions, or 1 of 3 shards.
- Without the key, the query reads all 3 partitions, or all 3 shards.
- The machine with all 3 partitions is full. Every shard still has room.
- Every query is done, so all 4 machines are free.

**Its known weakness.** Every read weighs the same, and keys arrive evenly, so no shard runs hot. Nothing shows the router, the network or a commit across shards.

**The other drawings of this post.** Only the photo of the global cuisine aisle. Keep it as it is: one store, divided by signs for Milan, Tokyo and Mexico, is what partitions look like. The model replaces Split. The old PingCAP diagram in public/ is on no page, so nothing has to be recreated.

**The text.** Add one sentence before the model: "Below, each balloon is a machine, each box holds a third of the accounts, and each peg is a query reading that box." No other sentence has to change. The planner, the router and the distributed commit stay in the prose, because the model doesn't show them.

## Directions from the design lead (they win where they differ from the above)

- Four hot-air balloons are the silhouette: large, round, well-shaped envelopes with fine seams (a turned body with shallow grooves is enough), short cords, and baskets that are open boxes. All four balloons are equal, because all four machines are equal.
- Each slides on a slim upright rod (behind or through the balloon) that stands in one long, low, gently curved base. How low a balloon hangs follows from its load, through a spring you don't need to show. It goes up and down softly, and never touches another one.
- On the left one balloon carries a wide basket with three boxes, A, B and C: three partitions of one database. On the right three balloons each carry one such box: A, B and C, three shards. "1 machine" and "3 machines", or "partitions" and "shards", are printed on the base.
- A query is a peg that is put into every box it has to read, in both designs at once: with the key one box, without it three. The newest pegs are orange, older ones gray. They are thick enough to count on a phone.
- When the single balloon stands on the ground, that machine is full, and the shards still float. Then the button takes all pegs out ("Start again") or, better, old queries end by themselves after some more.
- Main button "Send a query". Switch "The query names the key", on at first, as in the drawing before. Keep the numbers of the note: 1 of 3 or 3 of 3.
- Think about why a query without the key costs the shards just as much each: all three sink. Adding machines doesn't make that query cheaper. One of the sentences may say so.

# street-maps: Map on strings

**The lesson.** A finished page can hold a live map: it only has an opening, and your browser fetches the few square pictures that show in it.

**What must stay true**

- The page is finished before anyone opens it. It holds words, code and an empty place, but not one picture of the map.
- Leaflet asks only for pictures that overlap the map's place, the middle ones first. OpenStreetMap's rules forbid fetching any others ahead of time.
- A picture that has come is kept, so dragging the map back doesn't ask for it again.
- When OpenStreetMap doesn't answer, the page is still complete. Only squares of the map are missing. Pictures already there stay.

**Facts and numbers to keep.** The live Leaflet map of Alexanderplatz (52.5219, 13.4132): 420 pixels high, to drag and zoom, with its orange marker and the credit for OpenStreetMap. It opens at zoom 11, which is 30 km across: 9 pictures on an ordinary wide screen, 24 on a sharp one.

**The object.** A small toy stage. Its front is a white page that never moves: title, opening, two carved lines. Behind it, five columns of two map squares hang on strings from a bar marked OpenStreetMap. A dark back wall shows where one is missing.

**How it works.** The page is fixed: it was built ahead of time. Dragging slides the columns behind it. Each string has a catch that only the opening releases, so a column drops as soon as its edge shows: the browser asks for what it has to show. Once down, it stays: pictures are kept. A brake holds every string: OpenStreetMap doesn't answer.

**What the reader does.** Drag the map west or east. Switch: OpenStreetMap answers. Once all ten have come: next reader. Does dragging back need the pictures again? What is left of the page when OpenStreetMap is silent?

**How it opens.** The map has just moved one step east, and the new column hangs halfway down. By itself it sinks into the gap and sways to rest.

**Sentences to start from**

- The map moved one step, so 2 more pictures are on their way.
- 8 of these 10 pictures have come: only those that the page had to show.
- Back again. The browser kept these pictures, so none had to come.
- OpenStreetMap is silent. The page is complete, but 2 squares of map are missing.
- The next reader gets the same page, and 6 pictures of their own.

**Its known weakness.** Ten pictures stand for billions. A real map also moves up and down and zooms. OpenStreetMap sends copies, and a browser forgets its own after a while.

**The other drawings of this post.** The real map is the subject and stays first, live, with its credit. The machine adds what it hides: the squares, and who sends them. Open the map at zoom 16, which shows streets, not 11, all of Berlin. One switch pulls its squares apart, one line counts them as they come. Sketch: (a sketch that was not kept), code: (a sketch that was not kept)

**The text.** Keep the first and last sentences, and both links. Between them: "The page was built ahead of time, with an empty place for the map. In your browser, Leaflet fills it with square pictures. It asks OpenStreetMap only for the ones that show, and keeps them for a while." The machine goes right after that.

## Directions from the design lead (they win where they differ from the above)

- The real map stays first in the post, live and unchanged. Its component is shared: don't touch it, also not its zoom. The machine comes after the text that it explains.
- The sketch named above is close to what I want: a small toy stage with a page in front and squares of map that hang on strings behind it. Make it finer: slim posts, a rounded beam with "OpenStreetMap", a page with a large window, "Street Maps" as its title and two gray lines as its text.
- The squares of map are thin wooden tiles that together show the streets around a real place: Alexanderplatz. Draw a few broad streets, the railway and a park as raised or inlaid shapes in white, gray and warm gray that run on from tile to tile. No labels. The orange pin marks the place, as in the post.
- Everything turns on this: a tile comes down only when its place shows in the page's window, and it stays when it has come. Decide that from the positions, never by a list.
- Moving the map (a black knob, or pressing left and right of the window, or the buttons) slides all columns by one tile behind the page. The page itself never moves.
- Buttons: "Move the map east" and back ("west") as one button that turns round at the end, with `room`. Switch: "OpenStreetMap answers". When it is off, new places stay dark and the page is still complete; when it is on again, the missing tiles come down.
- Let ten tiles be enough: five columns of two, of which three columns show.

# talking-to-my-computer: Five sliced letters

**The lesson.** Hold one key while you talk. Let go, and a model on your own computer writes down what you said.

**What must stay true**

- It hears only while the key is down. What you say before or after that is not in the text.
- With Whisper, no text appears while you talk. It gets the recording when the key comes up. Then the words arrive together, at the cursor.
- It all happens on the computer itself. The recording is not sent anywhere, and no internet is needed once the model is there.
- Whisper reads the whole recording, up to 30 seconds at a time, and picks likely words. Sounds do not match letters one by one.

**Facts and numbers to keep.** Which key it is: Right Option, the second key right of the space bar, the only orange one of the 64 keys drawn now. On the model it is the only black key, printed option, next to command and the space bar.

**The object.** A low console with five orange letters on small turning discs: hello. Each is cut into three upright slices, the full one in front and two shorter ones behind. On its sloped front: space bar, command, and one black key, option.

**How it works.** Seen edge-on, a letter's three slices are three bars of a voice message. Hold the key, and all five letters turn to this sound side. Let go, and a spring turns them to text, left to right. Only one side shows at a time: nothing is written while you talk, and only your finger keeps it listening.

**What the reader does.** Button: Hold the key, then Let go. A letter can also be turned by hand, and springs back. What does my computer have while I talk, and what when I let go?

**How it opens.** The key has just come up: h and e are text, the third letter is turning, the last two are still sound. By itself, the rest turns too: hello.

**Sentences to start from**

- The key came up. Whisper is turning the sound into text.
- The key is up. Whisper wrote what it heard, without the internet: hello.
- The key is down. The computer hears sound, and writes nothing yet.
- One letter, two sides: three bars of sound, or an h.

**Its known weakness.** Sound has no letters in it: Whisper hears the whole recording, picks likely words, and can mishear. Handy now also offers streaming models, which needn't wait for the key.

**The other drawings of this post.** None: the post has one drawing, and the model replaces it. I rendered rough previews to check that the ideas read, the first one also at 340 pixels: (a sketch that was not kept) and (a sketch that was not kept), the other two: (a sketch that was not kept)

**The text.** None has to change. One sentence should be added after "Right Option key", because the lesson belongs in the prose too: "It listens while the key is down, and writes when it comes up." That is how Handy works by default. The author should confirm that he holds the key and doesn't tap it.

## Directions from the design lead (they win where they differ from the above)

- This is one of the best ideas of all, so give it the best finish: five large orange letters, "hello", each cut into three upright slices, on round discs. Seen from their edge they are the bars of a voice message, seen from the front they are text. The sketch named above proves that it works.
- Get the letters right: strong, rounded, friendly shapes that look drawn and not computed. Both views count, so choose the lengths and heights of the slices so that turned by 90 degrees the row looks like a real sound wave: lively, with loud and soft places.
- The console is low and slim with a sloped front. On it lie the space bar, "command" and the one black key, "option", with the proportions of a real keyboard. They are flat, wide and slightly dished.
- While the key is down, the bars are alive: they may shiver a little, as sound does. When it comes up, the letters turn one after another, left to right, about 0.12 s apart, each with a small swing before it rests: that is Whisper at work, after you have let go.
- Hold and let go on the model with a real press as well, if the kit can tell the end of a press; if not, one press is down and the next one is up. The button does the same: "Hold the key" and "Let go", with `room`.
- Only one control. If you like, let a reader turn a single letter by pressing it; it springs back.
- The word stays "hello". Nothing in the text changes, except the one sentence from the note: "It listens while the key is down, and writes when it comes up." (That is how Handy works by default. Say in your doubts that the author should confirm it.)

# the-big-database-at-work: Wardrobe and coat rail

**The lesson.** Speed depends on how much of the data you keep using, not on how much you keep. The part in use must fit in memory.

**What must stay true**

- Once warm, memory is always full. A page comes in only when the one unused for longest leaves. Rereading a page pushes nothing out.
- A page on disk takes equally long however old it is and however much is stored. The index leads straight to it.
- A query that needs the disk takes about ten times as long, not a hundred or a thousand times.
- 98.7% counts page reads, not queries. A lookup reads about four pages, and the upper three are nearly always in memory.

**Facts and numbers to keep.** 100 GiB of 14.8 TiB is one part in 152, and it answers 98.7% of page reads. Recent rows and the upper index levels take 33 to 56 of the 100 GiB. An index has four levels: 1, 1,000, 1 million and 1 billion pages, only the last on disk.

**The object.** A white toy wardrobe, marked 14.8 TiB. Its rail runs on out of the side, to a post. Ten wooden coats hang on it, orange for recent rows, white for old ones. Six have room outside, marked 100 GiB. Sketch: (a sketch that was not kept)

**How it works.** Whatever is read is hung on the outer end and pushes the others along. If it came from outside, its own gap closes. If it came out of the wardrobe, the sixth coat has to go in. So coats in use stay outside, however big the wardrobe is. With the door, that way takes ten times as long.

**What the reader does.** Buttons: Recent row, Old row. Pressing a coat or the door does the same. What if somebody needs an old row? What if they keep asking for old ones?

**How it opens.** An old coat was just hung on the outer end. The door is half open, and the sixth coat is halfway in. It slides home, and the door shuts.

**Sentences to start from**

- An old row came from disk, so the page unused for longest had to go.
- A recent row was in memory, like 987 of every 1,000 page reads.
- In memory again. The 14.8 TiB on disk made no difference.
- One old row too many: a page that is still in use had to leave memory.
- This recent row had been pushed out, so it came from disk again.

**Its known weakness.** Pages are copied from disk, not moved. InnoDB also shields pages in use from pages read only once; here a few old rows are enough to push one out.

**The other drawings of this post.** The model replaces HitRate and ActiveData. Cut Regions: its sentence says the same, and /multi-region-data has the subject. Cut Hardware: the text has its numbers, except 5% of the cores. Keep Depth, flat, as the only drawing. It answers the other question: how a lookup finds one of 20 billion rows by reading four pages.

**The text.** Put the model after "Repeated reads keep the useful pages hot...". Add there: memory is always full, so a page that comes in replaces the one unused for longest. At the scale of the rail, the wardrobe would be 11 meters long. Add that 5% of the 32 cores are busy, which only the Hardware drawing says.

## Directions from the design lead (they win where they differ from the above)

- The author likes this post as it is, so treat its text with great care: only what the note says about where the model stands, and what has to be true beside it. Everything you take out has to be said in the text already, or be added in a few words.
- The sketch named above (`coats.machine.ts`) runs and is charming. Finish it: a white toy wardrobe with two doors and small feet, a round rail that runs out of its side to a slim post, wooden hangers with simple, thick little coats of felt or wood with rounded shoulders and two sleeves. Ten coats at most.
- "14.8 TiB" is printed on the wardrobe and "100 GiB" on the base below the rail outside. DOM names "disk" and "memory".
- Orange coats are recent rows, white ones are old rows. Outside there is room for exactly six. Whatever is read goes to the outer end, and the others move along by one. If it came out of the wardrobe, the sixth one, unused for longest, has to go in through the door. Never by hand of the code: it follows from the order on the rail.
- The way through the door takes about ten times as long as the way along the rail: 0.25 s against 2.5 s. That is the number of the post, and you should feel it.
- Main button "Read a recent row", second button "Read an old row". The coats and the door can be pressed too.
- The model replaces <HitRate /> and <ActiveData />. <Depth /> stays as it is, as the flat drawing. <Regions /> and <Hardware /> go: the sentences beside them say the same. Only the 5% of the 32 cores that are busy is said nowhere else: look at how the drawing says it and add it to the sentence about the cores.

# ticket-claiming: Gate or turnstile

**The lesson.** Seeing that a ticket is free doesn't make it yours. Looking and writing have to be one move, in the one place that decides.

**What must stay true**

- Any number of people can see that ticket 7 is free. Seeing it reserves nothing.
- In two steps, it goes wrong only when both look before either writes. One after the other, everything is fine.
- In one step, at the place all servers share, exactly one claim is told true, however close together they come.
- A claimed ticket stays claimed. A claim that comes too late changes nothing and is told false.

**Facts and numbers to keep.** Two people claim ticket 7 at the same time. One gets it and is told `true`, the other is told `false`. 7 is the only number, and both answers have to appear as words.

**The object.** Two wooden figures, orange A and blue B, on a narrow path past a post. Ticket 7 stands on the post while it is free. The post has one wing, a gate, or four, a turnstile. The far end says 'true'.

**How it works.** Going in is the look. Shutting the way behind you is the write, and takes ticket 7 off the post. A gate stays open until A shuts it, so B can slip in. On a turnstile, the wing that opens for A and the wing that closes behind A are one piece, and it turns only once.

**What the reader does.** A button for each person: first 'A looks', then 'A writes'. The switch 'Look and write in one step' adds three wings, and one press does both. What if B comes in between?

**How it opens.** A is through the gate and hasn't shut it, so ticket 7 still stands there. B walks in behind A.

**Sentences to start from**

- A saw that ticket 7 is free, but hasn't written a name on it yet.
- B looked before A had written, so B saw it free too.
- Both were told true, so two people have ticket 7.
- A wrote before B looked, so B was told false.
- A looked and wrote in one step, so B was told false.

**Its known weakness.** It has only one entrance. With a lock inside each server there are several, each with its own turnstile, and two people can get in again.

**The other drawings of this post.** none

**The text.** Only one sentence, under 'One server, many requests'. Instead of 'Two requests can both see that ticket 7 is free, and both write down their client.': 'If B looks after A has looked, but before A has written, both see that ticket 7 is free, and both are told `true`.' The sentence after it already names the switch.

## Directions from the design lead (they win where they differ from the above)

- Two wooden people, A orange and B blue, simple and well turned: a round head on a body like a skittle, a letter on the chest. They are about 40 high and carry nothing.
- The narrow path leads between two low walls to a post with an upright ticket, a large "7". Beside the post turns the gate: with the switch off it is a single wing that opens and has to be shut again; with it on it is a turnstile with four wings.
- What must be seen: with the gate, A goes in (A has looked: ticket 7 is free), the gate stands open behind A, and only when A shuts it does the ticket come off the post. In between, B can walk in too. With the turnstile, the wing that lets A in is the wing that shuts the way behind A. It turns once and locks.
- Whoever got in and has written down their name stands on a place marked "true". Two people on that place are the bug. Whoever is told no steps back to a place marked "false".
- A button for each person, "A" and "B", with a text that says the next step ("A looks", "A writes"), and `room`. The Switch "Look and write in one step". Three controls are right here. Pressing a person on the model does the same as its button.
- When both have their answer, the buttons start over with a free ticket 7.
- This page is unlisted: build it with the same care. The rest of the post stays as it is, except the one sentence in the note.

# top-k-recent-access: Turning ring towers

**The lesson.** A read counts for one day and then drops out, so the ranking can change while nobody reads anything.

**What must stay true**

- Every read from the last 24 hours counts as one, whether it is a minute or 23 hours old. Older reads count nothing.
- The day rolls: each read leaves a day after it happened, the oldest first. Nothing resets all counts at midnight.
- The answer has at most three keys. A key without a read in the last day is never in it, so there can be fewer.
- On a tie, the key that comes first by name wins. Time never goes back.

**Facts and numbers to keep.** Five named keys, and k = 3 returning the busiest three, in orange: theme 18, language 12, timezone 7, currency 4, avatar 1. Names and k = 3 stay. The counts shrink to about a third, 6, 4, 3, 2 and 1, so a reader can count them.

**The object.** A long wooden block with five square rods, one for each key, each inside a white rim. A read is a gray ring on a rod, with one finger sticking out. A crank turns all rods together. Three orange caps sit on the tallest stacks.

**How it works.** One turn is one day. The lowest ring hangs by its finger on the rim, and only the gap in front lets it fall, once per turn. So a read stays exactly a day, and the oldest leaves first. Height is the count. Three caps are k = 3. Rods stand in order of name, so a tie goes left.

**What the reader does.** 'Wait 3 hours' turns the crank: what if nobody reads anything? 'Read avatar' adds a ring on top: what does a new read change now, and a day later?

**How it opens.** language is second, but its three lowest rings are almost around. The crank turns three hours, they drop one after another, and a cap moves over to currency.

**Sentences to start from**

- 3 of the 4 reads that make language second are almost a day old.
- Nobody read anything, yet currency is third: 3 reads of language got too old.
- With 2 reads each, avatar beats currency, because its name comes first.
- The top three are theme with 6 reads, timezone with 3 and currency with 2.
- Nobody read anything for a whole day, so the answer is empty.

**Its known weakness.** Old reads drop the moment they are a day old. The code removes them only when somebody reads or asks. A rod holds eight rings, a key any number.

**The other drawings of this post.** none

**The text.** Add before the model: "Each ring is one read. The rods turn once a day, and a ring that has been all the way around drops out." Change "returns the three in orange" to "returns the three with a cap". Nothing else. Rough sketch: (a sketch that was not kept) (spare caps still need a peg to wait on)

## Directions from the design lead (they win where they differ from the above)

- Several sketches (`towers*.machine.ts` in the folder named above) run. Their idea works, their look has too many small parts: fewer rings, thicker, with plain fingers, and towers that you can compare at a glance.
- The object: a long, low wooden body on two feet with five upright rods, each in a round opening. The names of the five keys are printed on the front, in order of the alphabet: avatar, currency, language, theme, timezone. A crank at the side turns all rods.
- A read is a ring on a rod. Once a day it has been all the way round and drops out through the gap in front, into a tray or drawer below where you can see the old ones lie for a moment. The oldest one is always the lowest. New reads go on top.
- The three orange caps sit on the busiest three. When the order changes, a cap lifts, crosses in an arc, and sets down on its new place. If fewer than three keys have reads, the spare caps wait on pegs at the end.
- Show the age of a ring by where its finger points, and mark on one rim "now" and "24 h", so that a reader understands what turns.
- Main button "Wait 3 hours". Second button "Read avatar". Nothing is read while you wait: the ranking changes all the same. That is the lesson, so the opening must show it by itself.
- Decide the ranking only from the rings on the rods, with ties by name. Test it against a plain count of the reads of the last 24 hours, with 300 random presses.
- This page is unlisted: build it with the same care. Text as in the note.
