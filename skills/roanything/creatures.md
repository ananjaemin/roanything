# Creatures and monsters

Read this when the game needs a creature that people will remember. A body put together from boxes, balls and cylinders looks like a toy, and no amount of small parts fixes that.

## Choose the idea

- Look at what popular games of the genre are scared of or in love with (`research --charts horror`, `--about`). The ones people remember take one familiar, friendly thing and make a single thing about it badly wrong: its size, its length, the number of its arms. It can be read at one glance, stares, stays silent, and gives a clear sound or light before it comes.
- It does not have to be a person. An animal, a toy or something from next door is often stronger.
- Compare it with the creator's own earlier games first. A second game with the same monster is a disappointment.
- Draw three or four different ideas as pictures before building one, show them to the user, and let them choose. A picture takes seconds, a model takes an hour.
- Horror works without blood, gore or wounds. Roblox restricts those by age.

## Make the parts from pictures

`roanything model Head=art/head.png:4,4,4 Hand=art/hand.png:2,1.5,3` turns each picture into a textured model with the generator in Roblox Studio, about a minute each. They are saved in `src/shared/Models.rbxm`, which the game finds as `ReplicatedStorage.Shared.Models`. **Every model is uploaded to the user's Roblox account: ask first.** Studio must also be allowed to read the picture's folder. Making a name again replaces that model.

- One picture per part. Ask the picture generator for only that piece: "only the head, no neck, no chest, floating, plain grey background". A portrait turns into an ugly bust with a flat bottom. When the picture has a neck already, cut the outline of the jaw and ears out of it and lay it on a transparent or strongly different plain background. On light grey behind light skin the chin came out white, like a beard.
- "Sculpted 3D figure with thick clumps of fur" makes a better model than a photo.
- Straight pieces such as an upper arm, a forearm, a hand and a torso can be used several times. Seven models are enough for a body with six arms, a neck and three faces.
- For a hand that holds on to things, use a picture of a gripping hand, seen from the back, with a piece of the forearm in the same colour as the arm.
- A face that changes is several heads, of which one is shown.
- Look at the photos in `.roanything/models` from every side. They also show which way the part points.
- White parts with `Material = Rubber` look like skin. `SmoothPlastic` looks wet.
- Painted eyes look dead. Put balls of black glass in front of them with a very small neon ball as a glint.

## Put it together and move it

- Build it on the client, every part anchored, without collision, touch and query. Every frame, compute a few points (hip, chest, head, where each hand holds on) and put the parts between them. No joints or animations are needed.
- An arm is two bones: from the shoulder, the hand and both lengths, compute the elbow. A hint says which way it bends.
- A hand or foot that holds on stays at its place in the world until its step is over, then moves quickly to the next. Sliding hands look cheap. The length of a step follows from the distance it moves.
- Contrast scares: a head that stays perfectly still while the body behind it thrashes, a sweet face on the wrong body, a smile that does not change.
- One thing coming out of another reads only when the opening stays visible around it. Make it clearly smaller than the opening, begin in the dark with nothing but hands on the edge, and let it come in three or four sudden pulls with stillness between them, the head falling to the other side each time. One smooth move that fills the opening looks like a second head glued on.
- Write each pose as a function of time without memory. Then a playtest can photograph any moment, and every player sees the same.
- Put away everything that must not be seen yet, or an elbow sticks out behind the door.

## Keep it out of walls and its own face

A creature moved by code goes through everything unless something stops it, and players see that at once. Do not judge this from a few screenshots. Measure it.

- Write a probe as a playtest: step the pose through every scene in steps of 1/60 second, take a few hundred points of each part (`EditableMesh` vertices times the part's size) and note how deep each one is inside the walls, the ceiling, open doors and the head. Print the part, the obstacle, the moment and the depth. Also print the largest step of each hand and elbow in one frame, and the milliseconds a frame costs.
- Collect the real boxes of the level once per floor, sorted by place, and test against those. Numbers written by hand miss pipes, handles, lamps and window bars.
- Feet and hands: look for a free place near the wanted one when the step begins, then keep it. Between two places, lift the hand away from the wall in an arc.
- Elbows: try some 16 angles around the line from shoulder to wrist, and take the one that touches least and is nearest to the last one. Limit how fast it may turn, or it jumps to the other side in one frame.
- A hand too near to the head goes around it, as if the head were a slightly larger egg.
- Things that come around a corner need a path with a point beside the corner. A straight line goes through it.
- Begin every arm and the neck on the body, also while the body is hidden. One that follows with a delay shows its cut end.
- Search only among boxes the limb can reach. That took one creature with six arms from 0.9 to 0.3 milliseconds.

## Its skin has to load

A texture that was uploaded recently behaves badly in the first moments after joining. Seen in Studio, December 2026:

- A part whose texture is asked for in the first three seconds stays plain white for the whole session. Later copies of it stay white too.
- `ContentProvider:PreloadAsync` on such a part makes it glossy black. Do not use it for model textures.
- A part loads only once the camera looks at it, so what waits far away or hidden appears bare.

So wait four seconds, then keep one copy of every part in front of the camera but below the floor for some eight seconds, and show the creature only after that. `GetAssetFetchStatus(part.TextureID)` says `Success` when it worked. The warning "No asset content representation found" appears either way. A plain grey creature in a screenshot means that this went wrong, not that the light is bad.

White fur under a lamp glows with bloom and loses its face. Dim the lamp in scenes where it stands close, and give paper and signs next to it a colour near `150, 146, 134` instead of white.

## Its entrance

Let players see it once before it hunts them: first harmless and small, then one thing after another turns out wrong, then the lights go out and the chase begins. Play it in full in the first round and let players skip it later. A scene that takes over the camera has to end on its own, also when somebody leaves or joins in the middle of it.

- A low camera that stays where it is and only looks up makes a creature tall. Let it show all of itself, then hold that for a second or more in silence, with nothing moving but the head.
- A clock that jumps to every message of the server makes a scene stutter, and so does one correction per message (up to 19 ms in one frame, every 2 seconds). Let it run on the client, keep the difference to the server aside, and make it up over many frames: `behind * math.min(1, delta * 0.5)` in each.
- White fur close to the camera turned into a white spot although the lamp before it was dim. The cause was a second lamp without shadows behind it. Switch the lights off one by one to find such a thing.
- When the camera goes back to the player, Roblox moves it forward from behind and fades their body out over half a second, so they see their own back. Set `LocalTransparencyModifier = 1` on the parts of the own character after the Roblox camera has run, and keep the last picture of the scene until the camera is within a stud of `camera.Focus`. Together that takes 0 to 3 frames.

## Film it

Screenshots of a running game come at uneven times, and a video made from them stutters. In a **copy** of the project, replace `os.clock()` and the delta of every frame, on the server too, by an attribute that the playtest raises by 1/60 before each shot. 18 seconds are 1080 shots, about 20 minutes. Put them together with ffmpeg at 60 frames per second and mix the sounds from the scene's list of cues. Going through the frames one by one also shows faults that last a tenth of a second.

## Look at it

Photograph it in good light first (`shot(name, { from, at })`), in every pose, from the front, the side and where the player stands. Fix the shape there. Then look at it in the darkness of the game: what cannot be made out at a glance needs a light behind it or a bigger outline. Look at it in every other light it can stand in, too. What frightens in the dark can look like a toy under a lamp, so let it put lamps out as it comes near.
