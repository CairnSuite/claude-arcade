// The morning post. Pure words and small tables, no logic beyond unpacking them.
// Friends are written as {type}; the reader sees their name. {planet} is one of the player's own planets.

// A tiny errand: id: [label, event, how many, which ones count]. `max` keeps the best single try instead of adding up.
export const ERRANDS = {
  poke:    ['Tickle the planet 5 times', 'poke', 5],
  chat:    ['Say hello to 3 friends', 'chat', 3],
  guests:  ['Welcome 2 friends', 'resident', 2],
  land:    ['Land 6 rocks', 'land', 6],
  clay:    ['Land 3 clay rocks', 'land', 3, (d) => d.kind === 'clay'],
  ice:     ['Land 3 ice rocks', 'land', 3, (d) => d.kind === 'ice'],
  ember:   ['Land 3 ember rocks', 'land', 3, (d) => d.kind === 'ember'],
  seed:    ['Land 3 seed rocks', 'land', 3, (d) => d.kind === 'seed'],
  splash:  ['Splash 3 rocks into water', 'land', 3, (d) => !!d.onWater],
  lap:     ['Send a rock all the way round', 'lap', 1],
  laps:    ['Send one rock round twice', 'lap', 1, (d) => d.n >= 2],
  smoosh:  ['Smoosh 3 pairs of rocks', 'smoosh', 3],
  big:     ['Smoosh a really big rock', 'smoosh', 1, (d) => d.tier >= 3],
  hoop:    ['Thread a hoop', 'hoop', 1],
  hoops:   ['Thread 3 hoops', 'hoop', 3],
  moon:    ['Hang a moon', 'moon', 1],
  trees:   ['Grow 4 trees', 'sprout', 4, (d) => /^(tree_|world_tree)/.test(d.sprite)],
  flowers: ['Grow 5 flowers', 'sprout', 5, (d) => /^flower_/.test(d.sprite)],
  cloud:   ['Make a cloud from ice and ember', 'compound', 1, (d) => d.kind === 'cloud'],
  geode:   ['Make a geode from clay and ember', 'compound', 1, (d) => d.kind === 'geode'],
  meadow:  ['Make a meadow from clay and seed', 'compound', 1, (d) => d.kind === 'meadow'],
  reef:    ['Make a reef from ice and seed', 'compound', 1, (d) => d.kind === 'reef'],
  maple:   ['Make a maple from ember and seed', 'compound', 1, (d) => d.kind === 'maple'],
  snow:    ['Make snow from clay and ice', 'compound', 1, (d) => d.kind === 'snow'],
};

// Every friend's story: four letters, told in order. [errand, gift rock, words]
export const STORIES = {
  sheep: [
    ['seed', 'seed', 'I’ve started a suggestions box. So far the suggestions are all from me. The first says the box should be nearer the grass. I’ve accepted it.'],
    ['chat', 'clay', 'Somebody else has used the box! It says ‘moo’. I suspect {moose}, who met a cow once and has never really got over it.'],
    ['meadow', 'seed', 'I put ‘moo’ on the agenda, to be fair to everyone. We discussed it for an hour. {owl} took the minutes. It passed.'],
    ['poke', 'meadow', 'So that’s how we do mornings now. We stand on the hill and say moo at the sun. I can’t explain it. Attendance is excellent. Come if you’re up.'],
  ],
  fish: [
    ['splash', 'ice', 'I’m writing to ask if you got my last letter. I can’t remember sending it, so it may have been very good.'],
    ['ice', 'reef', 'Found a letter on the seabed! Somebody wants to know if you got their last letter. They sound lovely. Do you know them?'],
    ['chat', 'ice', 'I’ve written back to the letter person. I told them all about you. {octopus} says she knows the handwriting. All handwriting is new to me.'],
    ['reef', 'star', 'They wrote back! It says, ‘Dear {fish}, you’re doing very well.’ It smells faintly of buttons. I’ve hung it by the door so it’s a surprise every morning.'],
  ],
  crab: [
    ['land', 'clay', 'I’d like to go and see the hill. It’s straight in front of my house. You’ll see the difficulty.'],
    ['lap', 'clay', 'Set off for the hill. I’ve been round the whole planet and I’m home again. Lovely walk, though. Waved at the hill as it went past.'],
    ['clay', 'geode', '{snail} has offered to go to the hill for me and describe it. He left on Thursday. I can still see him. I’m holding his milk.'],
    ['splash', 'clay', 'I moved the front door. That’s all it took. It faces the sea now, and the hill’s directly to my left. I was there by ten. It’s a good hill.'],
  ],
  bird: [
    ['trees', 'seed', 'I’ve been asked to do the dawn on the next planet as well. It’s a big step. I’ve told them I only know the one dawn.'],
    ['poke', 'seed', 'Did both dawns today. I was late for the second and everyone lay there in the dark, very politely. I said sorry by singing quietly.'],
    ['hoop', 'maple', '{owl} is covering the other dawn while I rest my beak. He reads it aloud. People say it’s informative.'],
    ['chat', 'star', '{owl} is keeping the other dawn for good. He does it in his dressing gown. I’ve got my evenings back, and I’ve started on a second note. Don’t tell anyone.'],
  ],
  gnome: [
    ['cloud', 'clay', 'Bea has asked for a hat of her own. I said she lives in a hat. She said that’s a roof. I’ve had no answer to that since Sunday.'],
    ['smoosh', 'seed', 'Measured Bea for the hat. {narwhal} is making it out of a single strand. She says it’s the smallest job she’s ever had and by far the fussiest.'],
    ['meadow', 'cloud', 'The hat’s here and it fits. Bea wore it all day, under mine. Tonight there’s whispering up there. Bea lives alone, as far as I know.'],
    ['guests', 'star', 'I’ve met him. He’s called Clement and he’s about the size of a lentil. He came with the hat, he says. We’ve set another place for supper.'],
  ],
  boat: [
    ['splash', 'ice', 'Ship’s log. Left harbour at nine to find the edge of the map. Found it at ten. It’s where the jam was.'],
    ['ice', 'reef', 'Ship’s log. Sailing on to the next page. Nobody’s sure we’re allowed. The captain, who is a gull, says it smells of chips and to press on.'],
    ['snow', 'snow', 'Ship’s log. We’ve reached a part with nothing drawn on it at all. {penguin} was standing there. He said it was only snow. We drew him on anyway.'],
    ['laps', 'star', 'Ship’s log. Home for lunch, as promised, though in a different month. We’ve marked your pocket on the map with a small sandwich. It means good harbour.'],
  ],
  whale: [
    ['splash', 'ice', 'I’m told I’m taking up most of the sea. I’ve been breathing in since Monday. If anyone asks, I’m a smallish island.'],
    ['ice', 'ice', 'A family of ducks has moved onto me. They think I’m an island. I haven’t had the heart to sneeze.'],
    ['trees', 'seed', 'The ducks have put up a little fence. {lighthouse} shines round me now, so the boats don’t bump the garden. I’ve never been a landmark before.'],
    ['poke', 'star', 'I sneezed. The ducks went up, admired the view and came straight back down. They knew all along! They say I’m the nicest place they’ve ever lived.'],
  ],
  penguin: [
    ['snow', 'ice', 'I’ve been practising small talk on a snowman. He’s a wonderful listener. I told him about my shoes for an hour and he didn’t look away once.'],
    ['guests', 'snow', 'I’ve invited {polarbear} to tea, by post, from next door. It seemed less sudden. The snowman thinks I should have used a nicer stamp.'],
    ['chat', 'ice', 'She came! I said ‘snow’ and she said ‘yes’. We left it there, so as not to rush. The snowman’s smiling, though that may be the gravel.'],
    ['snow', 'star', '{polarbear} and I sat by the snowman all afternoon and nobody said a word. It was the best conversation I’ve ever had. I’ve undone my top button.'],
  ],
  fox: [
    ['maple', 'maple', 'You’ll have noticed nobody lives behind the third maple. I’m writing to confirm it. Nobody does, and she’d like some biscuits.'],
    ['ember', 'ember', 'Thank you for the biscuits, which nobody ate. Nobody has also borrowed a blanket from {hedgehog}. It’s full of pins, but it’s a very good orange.'],
    ['snow', 'snow', 'It’s snowed, and I’m the only orange thing for miles. People keep saying hello. It’s been awful. I’ve had four conversations and a bun.'],
    ['trees', 'star', 'The leaves are back, so I can hide again. I’ve put a little bell on, though, so people know where not to look. It’s been ringing all day. Come round.'],
  ],
  capybara: [
    ['splash', 'ember', 'Somebody has put a second tap on the bath. I haven’t touched it. I’m not saying I won’t. Water’s nice.'],
    ['cloud', 'cloud', 'Turned the second tap. It’s bubbles. I’d like it on record that I didn’t smile. {otter} was there and will back me up.'],
    ['land', 'ember', 'The orange fell off my head and nobody moved for some time. Then it floated. We’ve both learned something. It’s having some time to itself.'],
    ['guests', 'star', 'There’s a queue for the bath. I looked at them all and moved over about an inch. Eight got in. The orange is back up top. No further questions.'],
  ],
  turtle: [
    ['land', 'clay', 'I’ve set off to bring you a cake. You’ll have it in good time, dear, so don’t fill up on anything between now and spring.'],
    ['lap', 'seed', 'Making lovely progress with the cake. Overtook {snail} this morning. He’s been talking me through it ever since, as it’s still happening.'],
    ['cloud', 'cloud', 'It’s come on to rain, so I’ve popped the cake inside my shell and I’m out here with the umbrella. We take it in turns.'],
    ['reef', 'star', 'I’m at your gate! The cake’s gone a bit firm. {hedgehog} says it’ll make a smashing doorstep, so that’s what it is now. Happy birthday for whenever it was.'],
  ],
  giraffe: [
    ['cloud', 'cloud', 'Hello from up here. There’s a cloud I see most mornings and we’ve started nodding. I don’t know its name, and it feels late to ask.'],
    ['trees', 'cloud', 'The cloud rained on my birthday. Only on me, and only a bit. I think it was a present. My ears have never been so clean.'],
    ['trees', 'seed', 'No cloud today. I’ve been looking since six. {balloon} is going up to ask around. I’ve left a leaf out in case.'],
    ['cloud', 'star', 'It’s back! It had gone to see the sea, and it’s brought me some. I’m soaked. I did ask, in the end. It’s called Kenneth.'],
  ],
  dragon: [
    ['ember', 'ember', 'Written in bed. I dreamed I was the candle on somebody’s cake. Woke up and the curtains were on fire, only slightly. Night night.'],
    ['ember', 'ember', 'There’s an egg in my volcano. {phoenix} is between feathers and asked if I’d keep it warm. I’m lying on it as hard as I can. Busiest week of my life.'],
    ['geode', 'geode', 'The egg hatched while I was asleep. He thinks I’m a hill. He’s called me Hill all day, and I’ve found I answer to it.'],
    ['poke', 'star', '{phoenix} has his own place now, round the other side. He still comes back at bedtime to sit on the hill. I stay up for it. Sometimes till seven.'],
  ],
  fireflies: [
    ['trees', 'seed', 'Night Shift here. Big Dave’s bulb has gone again, so if you see a gap in the dark, that’s him. He says hello from it.'],
    ['chat', 'ember', 'Night Shift. We wrote you a letter in the air last night, but Dave’s the full stop, so it just kept going.'],
    ['smoosh', 'ember', 'Night Shift. {moose} has lent Dave a bulb off his antlers. It’s green and nine times the size of him. He’s very proud and he can’t take off.'],
    ['hoop', 'star', 'Night Shift. Dave’s own bulb came back on, all by itself, while he was laughing at something. So we finished your letter. It said goodnight. Full stop.'],
  ],
  lighthouse: [
    ['splash', 'clay', 'I’ve asked {boat} to dinner. I’d have it at mine, but mine is mostly stairs. Do you think a boat minds stairs?'],
    ['ice', 'ice', '{boat} couldn’t manage the stairs. We had dinner through the window, once every eight seconds, as I came round. It was soup.'],
    ['lap', 'cloud', '{moth} sat up with me last night and asked if I ever look at anything properly. I said I go round. She said I could always go round slower.'],
    ['laps', 'star', 'I slowed down, just on the sea side. {boat} slowed down too. You get a good long look at somebody that way. We’ve kept the soup going.'],
  ],
  balloon: [
    ['cloud', 'cloud', 'Only up for five minutes, love, but you should know your chimney leans and {giraffe} isn’t wearing a vest. I’ve dropped him one of mine.'],
    ['trees', 'clay', 'The vest went over his head and it’s still going down. We’re giving it till the weekend. I’ve packed egg sandwiches in case it becomes a search.'],
    ['hoop', 'cloud', 'The vest’s come out at the bottom! He says it tickled at the knees. It’s twenty feet long now, so he’s kept it on. He says it’s like being hugged slowly.'],
    ['ember', 'star', 'Came down to do some ironing and found I’d been gone two years. The kettle was still warm. {dragon} had been popping in. I had a little cry, then dusted.'],
  ],
  rabbit: [
    ['laps', 'clay', 'I’ve had a letter about the rent. It’s from me. I’m the landlord up here as well, it turns out. I’ve been quite firm.'],
    ['smoosh', 'geode', 'I wrote back to the landlord asking for more time. I was very moved by it. I’ve given me until Friday and a small biscuit.'],
    ['seed', 'seed', 'I lost track of which of me was cross and paid the rent twice. There’s a great heap of carrots here now and nobody knows whose they are.'],
    ['moon', 'star', 'I’ve thrown the spare carrots down to you all. Mind your heads. {moose} caught two and hung them on his antlers. He’s been looking for the switch ever since.'],
  ],
  ufo: [
    ['poke', 'clay', 'REPORT. Planet is round. It laughed when touched. I touched it again, for science. I have now done forty sciences and my arm is tired.'],
    ['seed', 'seed', 'REPORT. A local called {sheep} gave me a leaflet about grass. I sent it Home. They’ve asked for the next one. They’d like to know how it ends.'],
    ['chat', 'cloud', 'REPORT. Home wants a sample of ‘cosy’. I’ve looked everywhere, and it won’t go in the jar. {capybara} told me to sit down.'],
    ['lap', 'star', 'REPORT. Sat down. Have found cosy. It was in the sitting. I’ve told Home the jar broke, so I’d better stay on and keep looking. Is there cake?'],
  ],
  moth: [
    ['chat', 'clay', 'I don’t want to make a fuss about the cabin curtains. They’re very nice curtains. I’m only saying they were longer when I arrived.'],
    ['flowers', 'seed', 'I wrote to the cabin to say sorry about the curtains. Then I ate the envelope, from nerves. Would you tell them for me, dear?'],
    ['smoosh', 'geode', '{octopus} has sent me a tin of buttons to suck when I’m peckish. There’s no goodness in them, but they do click, and it keeps me off the cushions.'],
    ['hoops', 'star', 'I’ve made the cabin new curtains. It took all winter and I only tasted one corner. They’ve hung them with that corner showing. I had to go and sit down.'],
  ],
  snail: [
    ['meadow', 'seed', 'I’m having my spout looked at. It whistles when I’m happy, and then people rush in with the milk. I feel I’m giving the wrong impression.'],
    ['land', 'clay', '{turtle} came about the spout. We’d booked her last spring. She listened to it for a whole afternoon and says there’s nothing wrong with me at all.'],
    ['poke', 'meadow', 'Tried being less happy, to save on milk. It lasted until about lunch. Then {bird} did a little peep outside and off I went like a train.'],
    ['guests', 'star', 'They’ve put a bench by my spout, and people bring their own cups. If you hear whistling, that’s four o’clock. It won’t matter if you’re late. I will be.'],
  ],
  hedgehog: [
    ['flowers', 'seed', 'I’ve made a cushion for anyone who’d like to sit near me. Near is about four feet. I’ve measured it and marked it with a pin.'],
    ['guests', 'clay', '{penguin} came and sat on the cushion. He said my pins were very smart, and stayed four feet away all afternoon. He’d brought gloves, for waving.'],
    ['clay', 'meadow', 'I’ve moved the cushion in to three feet. No reason. I’ve also put corks on the front row of pins, because I happened to have some corks.'],
    ['snow', 'star', 'Somebody hugged me on Sunday. It was {polarbear}. She’s got so much coat that she didn’t feel a thing. I did. I’ve put the cushion away.'],
  ],
  owl: [
    ['trees', 'maple', 'I have finished chapter two of my novel. The snail has reached the door. People will be on the edge of their seats, so I’ve written in some cushions.'],
    ['land', 'clay', '{snail} has read the book so far and finds it rushed. I’ve added four pages about the door. It’s a much better door now.'],
    ['chat', 'maple', 'I’ve lost my ending. It was on the back of a shopping list and I gave the list to {turtle}. If you see her, ask what she bought. It matters enormously.'],
    ['maple', 'star', 'She bought teacakes. So that’s how it ends: the snail gets in, and there are teacakes. I read it out to everybody. {snail} whistled all the way through.'],
  ],
  moose: [
    ['trees', 'ember', 'Evening. I’ve put my lights on a timer so I can sleep. They go off at ten. Then I lie there in the dark wondering if they’re all right.'],
    ['snow', 'snow', 'Somebody’s been steering by my antlers. {boat} turned up in the pines on Tuesday. They said not to worry, they’d been meaning to see a forest.'],
    ['splash', 'ember', 'I’ve been asked to stand on the beach and be a second lighthouse. I told {lighthouse} I’d hate to tread on his toes. He said he hasn’t got any.'],
    ['lap', 'star', 'I did the beach on Saturday so {lighthouse} could have a night off. His first. He sat behind me and watched the light on the water. He said, ‘So that’s what it does.’'],
  ],
  otter: [
    ['splash', 'clay', 'My pebble’s been asking about the bottom of the sea. I said that’s where pebbles come from, love. It’s gone very quiet.'],
    ['clay', 'reef', 'Took the pebble down for a visit. There are hundreds. I put it down for one second, and now I’m holding a pebble and I’m nearly sure it’s mine.'],
    ['reef', 'clay', 'It isn’t mine. Nice enough pebble, but we don’t laugh at the same things. {fish} is helping me look. He’s been thrilled to meet every single one.'],
    ['ice', 'star', 'Found it! It was sitting beside a very small one. I said, well, you might have mentioned. They’ve both come home. I’ve had to learn to float wider.'],
  ],
  camel: [
    ['land', 'clay', 'Gran’s coming to visit. She’s walking, so there’s no rush. She says she’ll know me by the blanket. I haven’t told her which name it’s got on.'],
    ['lap', 'ember', 'Postcard from Gran. She’s met {turtle} on the road and they’ve decided to walk together. I’ll expect them in about a year. I’ve put the kettle on low.'],
    ['geode', 'geode', 'There’s a Susan! She’s my cousin, and she turned up in a blanket that says {camel}. She’d never liked to mention it either. We’ve talked all night.'],
    ['guests', 'star', 'Gran’s here. She looked at me and Susan in each other’s blankets and said it was about time. She’d muddled them on purpose. She’d planned it since the wool.'],
  ],
  phoenix: [
    ['ember', 'ember', 'It’s my birthday again! I know I said that yesterday. I’ve kept you some cake from last time. It got a bit hot, so it’s a biscuit.'],
    ['geode', 'maple', 'Thank you for my birthday. You weren’t there, but I saved you a chair. {dragon} sat next to it and fell asleep in the jelly, which set.'],
    ['ember', 'ember', 'I asked {owl} how many birthdays I’ve had. He got to four hundred and had to lie down. I feel about six. I’m going to go on being six.'],
    ['poke', 'star', 'No birthday today! I went to bed and didn’t burst into flames once. {dragon} curled round me till morning, in case. So now I’m six and a day. It’s my record.'],
  ],
  polarbear: [
    ['snow', 'snow', 'Thank you for not visiting on Tuesday. It was a lovely quiet day, and I thought about you not being there several times.'],
    ['ice', 'ice', 'You didn’t visit on Thursday either. I’d got the second mug down, just to dust it. I’m not saying anything by that.'],
    ['chat', 'snow', '{penguin} has been round. He’s very easy company. He stands there like a lamp. I’ve told him Tuesdays are quiet, and he’s welcome to come and be quiet at them.'],
    ['guests', 'star', 'There were five of us being quiet on Tuesday. You could hear the snow land. I’ve bought more mugs. Yours has your name on, and a chip, so it’ll feel used.'],
  ],
  narwhal: [
    ['hoop', 'ice', 'I’ve dropped a stitch somewhere near the reef. If your sea starts to unravel, don’t pull anything. Write to me and stand still.'],
    ['reef', 'reef', 'Found the stitch. {octopus} had it in a jar marked ‘string, possibly’. She’d like to learn to knit. She’s bringing all her own hands.'],
    ['smoosh', 'ice', 'Teaching {octopus} to knit. She does four rows at once and then can’t find which of her is in it. We’ve had to cut her out twice.'],
    ['hoops', 'star', 'We’ve finished! It was going to be a hat, and it’s eleven yards long, so {whale} has it. She says nothing’s ever fitted her before. She wore it to bed.'],
  ],
  cat: [
    ['land', 'clay', 'Commander’s log. I have claimed a star. I’ve also claimed the next one. The box they came in is particularly good, and I’m in it.'],
    ['lap', 'ice', 'Commander’s log. {ufo} asked, politely, whether I own everything. I said I was still counting. We looked at the planet for an hour. Mine, I think.'],
    ['smoosh', 'geode', 'Commander’s log. Something made a small rumbling noise in the dark. I wasn’t frightened. I was simply on top of {ufo}, very quickly, with my claws out.'],
    ['poke', 'star', 'Commander’s log. The rumbling was me. I purr, apparently. {ufo} recorded it and sent it Home, and they play it there at bedtime. I’m allowing this.'],
  ],
  octopus: [
    ['smoosh', 'geode', 'Dear customer, the shop is open. We’ve buttons in every colour and also some lentils. Eight hands, and I still picked up the wrong box.'],
    ['chat', 'clay', 'Sold a lentil! A tiny gentleman came down from {gnome}’s hat, looking for a chair. I sewed two holes in it first, so it wouldn’t feel out of place here.'],
    ['splash', 'reef', 'I’ve one button nobody wants. It’s blue, and it’s got five holes. Nobody knows what the fifth one’s for. I’ve been taking it out to look at the sea.'],
    ['hoops', 'star', 'I’ve found a home for the blue button. I sewed it over the shop door. Press it when you’re passing. It doesn’t ring, but I’ll know.'],
  ],
};

// Seasons: one line each. id, name, first day, last day (month.day), friend in costume, what they wear, a little dressing for the sky, two thread colours.
// Ranges may run over new year. If two overlap, the later line wins.
export const SEASONS = [
  ['newthread', 'New Thread',        12.27, 1.08, 'sheep',      'paper crown',     'sparkle',   '#f4c361', '#bfe3e4'],
  ['mittens',   'Mitten Weather',     1.14, 2.02, 'octopus',    'eight mittens',   'snow',      '#c9695b', '#f6e7cb'],
  ['kindpost',  'The Kind Post',      2.08, 2.17, 'fish',       'paper heart',     'heart',     '#e9836f', '#f6e7cb'],
  ['pancakes',  'Pancake Week',       2.24, 3.05, 'dragon',     'frying pan',      'cotton_a',  '#f4c361', '#d99a78'],
  ['buds',      'First Buds',         3.16, 3.31, 'giraffe',    'flower garland',  'flower_a',  '#7fa65a', '#e9836f'],
  ['eggs',      'The Great Egg Muddle', 4.02, 4.18, 'rabbit',   'egg basket',      'flower_b',  '#b49ac6', '#f4c361'],
  ['kites',     'Kite Weather',       5.02, 5.16, 'balloon',    'kite tail',       'cotton_a',  '#ef7d4f', '#bfe3e4'],
  ['longlight', 'Long Evenings',      6.14, 6.29, 'fireflies',  'sunglasses',      'firefly',   '#f4c361', '#7fa65a'],
  ['seaside',   'Seaside Fortnight',  7.12, 7.28, 'crab',       'sandcastle flag', 'bubble',    '#3fa7a6', '#f4c361'],
  ['starfall',  'Falling Stars',      8.08, 8.19, 'cat',        'star catcher',    'sparkle',   '#bfe3e4', '#f4c361'],
  ['jam',       'Jam Weather',        9.01, 9.12, 'polarbear',  'jam spoon',       'crumb',     '#c9695b', '#d99a78'],
  ['bigmoon',   'The Big Moon',       9.19, 10.03, 'moose',     'nightcap',        'icon_moon', '#f4c361', '#5b3a4b'],
  ['ghosts',    'Bedsheet Ghosts',   10.21, 11.01, 'gnome',     'mushroom outfit', 'mushroom',  '#ef7d4f', '#5b3a4b'],
  ['lanterns',  'Lantern Walk',      11.08, 11.21, 'lighthouse', 'paper lantern',  'firefly',   '#ef7d4f', '#f4c361'],
  ['tinsel',    'Tinsel',            12.08, 12.26, 'penguin',   'festive jumper',  'knot',      '#c9695b', '#7fa65a'],
].map(([id, name, from, to, friend, outfit, dressing, thread, accent]) => ({ id, name, from, to, friend, outfit, dressing, thread, accent }));

// [season, friend, errand, gift, words]
export const SEASONAL = [
  ['newthread', 'sheep', 'seed', 'seed', 'Happy new year. I’ve made a resolution, which is that everybody else should walk round the grass. I’ve put up a sign. It looks very natural.'],
  ['newthread', 'turtle', 'land', 'star', 'Happy new year, dear! I posted this in June, so I hope it’s on time. If it’s some other year by now, have that one with my love.'],
  ['mittens', 'octopus', 'smoosh', 'snow', 'It’s mitten weather, so I’ve been getting dressed since Monday. Seven are on. I can’t do the last one, on account of the mittens. Could you pop by?'],
  ['mittens', 'narwhal', 'snow', 'ice', 'Somebody’s left one red mitten on the shore. It’s too small for {polarbear} and too big for Bea. I’ve knitted it a friend while it waits.'],
  ['kindpost', 'fish', 'splash', 'reef', 'I’ve had a card with a heart on it and no name. I think it’s from the handsome fish. I’ve sent him the same one. We’re both thrilled.'],
  ['kindpost', 'hedgehog', 'flowers', 'meadow', 'I’ve sent everyone a paper heart, pinned on. I’m told that’s an alarming thing to get in the post. It’s meant warmly. Pins are how I keep things.'],
  ['pancakes', 'dragon', 'ember', 'ember', 'It’s pancake week and I’m the pan. They cook them on my tummy while I sleep. I woke up with lemon on me and a lovely feeling of being useful.'],
  ['buds', 'giraffe', 'trees', 'seed', 'The first buds are out. I’ve seen them from above, and I’d like to say well done to everybody down there pushing.'],
  ['buds', 'snail', 'seed', 'meadow', 'I’ve planted a seed and I’m watching it come up. {turtle} says it’s the most exciting thing she’s seen since the last one. We’ve brought a flask.'],
  ['eggs', 'rabbit', 'lap', 'seed', 'I’ve hidden eggs all over the place and lost the list. I can tell you there’s one in my bed. The rest is between you and the eggs.'],
  ['eggs', 'bird', 'trees', 'maple', 'People keep finding painted eggs and asking if they’re mine. I’ve said yes to the blue one. It’s very well behaved.'],
  ['kites', 'balloon', 'hoop', 'cloud', 'It’s kite weather! I’ve brought the string, love, and tied the other end to {giraffe}. He’s nice and steady, and he does like to be asked.'],
  ['longlight', 'fireflies', 'chat', 'ember', 'Night Shift here. It’s not dark till ten, so we’re all sat in the break room, fully lit. Dave’s read the whole noticeboard. It’s mostly about Dave.'],
  ['longlight', 'owl', 'laps', 'maple', 'The evenings are so long that I’ve begun my bedtime reading at breakfast. The sun won’t go down till I finish the chapter. We’re both being stubborn.'],
  ['seaside', 'crab', 'splash', 'clay', 'Visitors have come with buckets and built a castle on my house. I went out to complain, and they cheered. I’m king now. It’s mostly waving.'],
  ['seaside', 'camel', 'ice', 'ember', 'Went to the seaside. It’s a desert that somebody’s left the tap on in. I paddled up to the knees and had to write and tell Gran.'],
  ['starfall', 'cat', 'laps', 'star', 'Commander’s log. The stars are falling. I’d like it known that I didn’t push these ones. I did say ‘go on, then’, but quietly.'],
  ['starfall', 'ufo', 'lap', 'star', 'REPORT. When a light crosses the sky, the locals shut their eyes and wish. I’ve asked Home to drive past more often.'],
  ['jam', 'polarbear', 'smoosh', 'ember', 'I made jam. It was one jar’s worth of quiet stirring and I enjoyed all of it. {penguin} did the label. It says ‘Jam, I believe.’'],
  ['jam', 'moth', 'flowers', 'maple', 'There’s jam on my scarf. I’m leaving it on until winter. Some people save up for a holiday, dear.'],
  ['bigmoon', 'moose', 'big', 'geode', 'That moon’s enormous tonight. I’ve turned my lights off, out of respect. It’s the first time I’ve seen my own feet in months. They’re fine.'],
  ['bigmoon', 'rabbit', 'moon', 'star', 'The moon’s at its very biggest, so I’ve got a spare room until Thursday. You’d be welcome. Bring a jumper and don’t lean on the edge.'],
  ['ghosts', 'gnome', 'meadow', 'seed', 'Bea went out dressed as a mushroom and won a prize. I went as a mushroom too. The judges thought I’d just popped in.'],
  ['ghosts', 'phoenix', 'ember', 'ember', 'I went to the party as a ghost. I had a sheet and everything. Then I sneezed. I’m keeping the bit with the eyeholes.'],
  ['lanterns', 'lighthouse', 'hoops', 'star', 'Everyone came down my path with lanterns last night. Hundreds of little lights, all stood there, waving. I’ve never been on that end of it before.'],
  ['tinsel', 'penguin', 'chat', 'snow', 'I’m told the season calls for a jumper, so I’ve put one on over the suit. {polarbear} said I looked relaxed. I’ve sat very still since, to keep it in.'],
  ['tinsel', 'whale', 'guests', 'ice', 'They couldn’t find a big enough tree, so they’ve decorated me. There’s a star on my tail. If I hold still until new year, there’s a mince pie in it.'],
];

// Letters about two friends. [who writes, who it is about, errand, gift, words]
export const PAIR_LETTERS = [
  ['turtle', 'snail', 'land', 'seed', '{snail} and I are racing again, dear. He’s ahead by one petal. We’ve both stopped to look at the petal. It’s a beauty, so that’s Tuesday gone.'],
  ['boat', 'lighthouse', 'splash', 'ice', 'Ship’s log. {lighthouse} has asked us not to sail at night, as he can’t sleep for worrying. We said lighthouses aren’t meant to sleep. Nobody had ever told him.'],
  ['capybara', 'otter', 'splash', 'clay', '{otter} floated into my bath by mistake on Monday. She hasn’t noticed. I’ve not brought it up. Her pebble’s in here too. It’s got its own towel.'],
  ['whale', 'narwhal', 'ice', 'ice', '{narwhal} and I are a duet now. She does the high part and I do the part that moves the furniture. We’ve been asked to rehearse further out.'],
  ['phoenix', 'dragon', 'ember', 'ember', '{dragon} and I toasted some marshmallows. We didn’t mean to. We were only chatting, and they were on the other side of the room.'],
  ['fireflies', 'owl', 'trees', 'maple', 'Night Shift. Thursdays we’re the reading lamp for {owl}. He turns the page and we all shuffle along. Dave’s cried twice, and it’s a cookery book.'],
  ['fish', 'cat', 'splash', 'ice', 'There’s a big round eye that looks at me through the top of the sea. I’ve told it all my news. It purrs. I think it’s the moon.'],
  ['narwhal', 'penguin', 'snow', 'snow', '{penguin} asked if his socks came in black. I said they came in wool. He keeps the stripy ones in his top pocket now and shows them to people he trusts.'],
  ['sheep', 'hedgehog', 'meadow', 'clay', '{hedgehog} has made me a jumper out of my own wool. I’ve put it on. I’m exactly as I was, but with sleeves.'],
  ['balloon', 'lighthouse', 'hoop', 'cloud', '{lighthouse} still has my hanky. He’s waved it so long it’s faded down one side. I’ve told him to hang on to it, love, and dropped him a spare for Sundays.'],
  ['octopus', 'moose', 'smoosh', 'geode', '{moose} came in for one hat button and stayed till closing. I was counting stock in the dark, and he offered to hold the lamp. He is the lamp.'],
  ['rabbit', 'ufo', 'laps', 'geode', '{ufo} parked on my moon without asking, so I left a firm note. Next morning there was a carrot under it. That’s a reserved space now.'],
  ['snail', 'gnome', 'meadow', 'seed', 'Bea came round for tea and had a bath in the sugar bowl. I’ve told {gnome} it’s no bother. I only take one lump, and she’s very clean.'],
  ['bird', 'giraffe', 'trees', 'seed', 'I do the dawn from the top of {giraffe} now. It gets there quicker. He says it’s like having an idea every morning at five.'],
  ['crab', 'octopus', 'clay', 'reef', '{octopus} is teaching me to dance. She leads with six and keeps two back for emergencies. I only go left, so we’ve booked the long hall.'],
  ['camel', 'polarbear', 'snow', 'snow', '{polarbear} and I have swapped houses for a week. I’m in every blanket I own. She sent a postcard of some sand. All it says is ‘Bright.’'],
  ['fox', 'fireflies', 'maple', 'maple', '{fireflies} have promised not to light up near the third maple. In return, nobody lives there, and nobody left them a plate of biscuits.'],
  ['moth', 'sheep', 'flowers', 'clay', '{sheep} and I had a lovely sit on the hill, dear. We talked about the weather. I said what a beautiful coat she had, and she moved the picnic.'],
  ['otter', 'turtle', 'reef', 'reef', '{turtle} gave me a lift to the spring sale. We were a little late, but we were first in the queue for the autumn one. I got the pebble a hat.'],
  ['hedgehog', 'penguin', 'clay', 'ice', '{penguin} asked me to take his suit in. I said it’s feathers. He went quiet, then asked if I’d do it anyway. I gave it a brush and called it a fitting.'],
];

// Letters about a planet of yours, sewn into the quilt. [friend, errand, gift, words]
export const QUILT_LETTERS = [
  ['turtle', 'land', 'clay', 'I stopped by {planet} on my way home, dear. It was asleep, so I only whispered. I’ve left the gate open an inch in case you’re passing.'],
  ['moth', 'hoop', 'seed', 'I had a look at your patch for {planet}, dear. Beautiful stitching. I didn’t lick it. I’m only telling you that I thought about it.'],
  ['sheep', 'seed', 'seed', 'I’ve reviewed {planet}. The grass was good when I left, and I hear it’s carried on without me. I’ve marked it down slightly for that.'],
  ['bird', 'trees', 'seed', 'Sang over at {planet} this morning. It opened one eye, smiled and went back to sleep. That’s the best review I’ve ever had.'],
  ['owl', 'chat', 'maple', 'I looked up {planet} in the library and found nothing, so I’ve written the entry myself. It says, ‘Warm. See also: home.’'],
  ['lighthouse', 'lap', 'ice', 'On a clear night I can just see {planet} from the top. I give it one extra flash before bed. It’s never flashed back, but it did once hiccup.'],
  ['boat', 'splash', 'ice', 'Ship’s log. Called in at {planet} for supplies. It was so pleased to see us that we forgot what we’d come for. Left with nothing. Lovely visit.'],
  ['balloon', 'cloud', 'cloud', 'I flew over {planet} last night, love. You’d left a light on. I was going to see to it, but somebody down there was reading.'],
  ['ufo', 'land', 'clay', 'REPORT. I showed Home a picture of {planet}. They asked how it was built. I said you threw rocks at it, kindly. They’re having a go.'],
  ['cat', 'poke', 'geode', 'Commander’s log. I’ve sat on {planet}. It’s the right size, and it’s warm in the middle. I have no further findings and I’m not getting up.'],
  ['fish', 'ice', 'reef', 'Somebody told me about a place called {planet}. It sounds wonderful. They said I used to live there! Imagine.'],
  ['hedgehog', 'smoosh', 'meadow', 'I checked your seams on {planet} while I was in that corner of the quilt. They’re holding. You pull the thread tight when you’re concentrating. So do I.'],
  ['camel', 'geode', 'ember', 'Walked over to {planet} to stretch my legs. Gran says a good planet smells of rain and toast. I stood there sniffing for an hour. She’s right.'],
  ['octopus', 'smoosh', 'geode', 'There was a loose thread on your {planet} patch, so I’ve put a button on it. Only a small one. Tell it I said hello.'],
  ['whale', 'splash', 'ice', 'I can hear {planet} snoring from here. It’s about a G. I’ve been humming along underneath, so it knows somebody’s in.'],
  ['snail', 'lap', 'clay', 'I’m walking over to {planet} to see how it’s getting on. Don’t say anything. I’d like it to be a surprise, and by then it’ll surprise me too.'],
];

// Short notes for a quiet day. [friend, errand, gift, words]
export const NOTES = [
  ['fish', 'splash', 'ice', 'I had something to tell you. It was either very important or about lunch. Here’s a rock while I think.'],
  ['capybara', 'land', 'ember', 'Nothing to report. Bath’s warm. I found this rock under the soap, and I thought you’d throw it better than I would.'],
  ['cat', 'poke', 'clay', 'Commander’s log. Quiet day. Looked at a wall. I’m enclosing a rock, because the letter kept blowing about without one.'],
  ['penguin', 'chat', 'snow', 'I’ve nothing particular to say, and I wanted to say it properly. Please find one rock enclosed. Yours, with a small bow.'],
  ['dragon', 'ember', 'ember', 'Too sleepy for news. The mark in the corner is where I yawned. The rock’s been under my pillow, so it’s nice and warm.'],
  ['fireflies', 'trees', 'seed', 'Night Shift. No news, lovely dark. We all signed this one, but you’ll be reading it in daylight, so you’ll have to trust us.'],
  ['snail', 'land', 'seed', 'This was going to be a long letter, but the last post is on Friday and I can see the box from here. More next time.'],
  ['sheep', 'seed', 'seed', 'No news. The grass came up again, which I’m taking as a personal favour. I’ve sent you a rock to keep this from blowing onto it.'],
  ['bird', 'hoop', 'seed', 'Just a quick peep to say the dawn went well. There’s another one tomorrow, if you missed it. I’ve sent a rock in case you want to join in.'],
  ['crab', 'clay', 'clay', 'I was only passing, and now I’ve passed. If you find a rock on your step, that was me. I’ll wave on the way back round.'],
];

// Everything by id, unpacked once. kind: story, season, pair, quilt, note.
export const LETTERS = {};
const put = (id, kind, from, errand, gift, text, more) => { LETTERS[id] = { id, kind, from, errand, gift, text, ...more }; };
for (const t in STORIES) STORIES[t].forEach(([e, g, x], i) => put(`${t}.${i + 1}`, 'story', t, e, g, x, { part: i }));
{ const n = {}; for (const [s, t, e, g, x] of SEASONAL) { n[s] = (n[s] || 0) + 1; put(`${s}.${n[s]}`, 'season', t, e, g, x, { season: s }); } }
for (const [t, w, e, g, x] of PAIR_LETTERS) put(`${t}+${w}`, 'pair', t, e, g, x, { with: w });
for (const [t, e, g, x] of QUILT_LETTERS) put(`q.${t}`, 'quilt', t, e, g, x);
for (const [t, e, g, x] of NOTES) put(`n.${t}`, 'note', t, e, g, x);
export const FRIEND_TYPES = Object.keys(STORIES);
/** Puts names into a letter. nameOf(type) comes from the UI's own list of friends. */
export const fill = (text, nameOf, planet = '') => text.replace(/\{(\w+)\}/g, (_, t) => (t === 'planet' ? planet : nameOf(t) || 'a friend'));
