const assert = require('assert');
const { matchesSong } = require('../server/handlers/vgm');

const song = (game, ...aliases) => ({ game, aliases });
const yes = (guess, ...names) => assert(matchesSong(guess, song(...names)), `"${guess}" should count for ${names[0]}`);
const no = (guess, ...names) => assert(!matchesSong(guess, song(...names)), `"${guess}" should not count for ${names[0]}`);

yes('undertale', 'Undertale');
yes('undretale', 'Undertale');
yes('undretlae', 'Undertale');
yes('undertle', 'Undertale');
yes('undertalee', 'Undertale');
yes('udnertlae', 'Undertale');
no('undertail', 'Undertale');
no('undretlea', 'Undertale');
no('undertaker', 'Undertale');

yes('zleda', 'Zelda');
no('zelds', 'Zelda');
no('maria', 'Mafia');
yes('portla', 'Portal');
yes('portl', 'Portal');
no('prtl', 'Portal');
no('hola', 'Halo');
no('dom', 'Doom');

no('fallout 4', 'Fallout 3');
no('hades', 'Hades II');
no('left 4 dead', 'Left 4 Dead 2');
no('dark souls 2', 'Dark Souls III');
yes('drak souls 3', 'Dark Souls III');
no('mega man', 'Mega Man X');
no('sonic', 'Sonic R');
yes('sonci r', 'Sonic R');
no('sonic r', 'Sonic Mania', 'Sonic');

no('mario party 8', 'Mario Kart 8');
no('paper mario', 'Super Mario Bros.', 'Super Mario');
no('super mairo world', 'Super Mario World');
yes('kirby superstar', 'Kirby Super Star');
yes('kirby supr star', 'Kirby Super Star', 'Kirby');
yes('kriby', 'Kirby Super Star', 'Kirby');

console.log('typo check ok');
process.exit(0);
