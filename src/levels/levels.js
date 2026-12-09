// Data-driven level configuration. One shared gameplay scene renders all of these.
// current / target / options are fractions of the WHOLE tank.
// `mechanism` picks the level-specific reward animation; `bg` the painted environment.

export const TUTORIAL = {
  id: 0,
  key: 'tutorial',
  name: 'The Welcome Tank',
  bg: 'tutorial',
  current: '1/4',
  target: '2/4',
  action: 'add',
  options: ['1/4', '2/4', '3/4'],
  answer: '1/4',
  mechanism: 'pipe',
  ask: { amount: '2/4', text: 'of water, please!' },
  learning: 'One whole tank is four equal parts. Each part is one-fourth.',
  vo: { question: null, equation: 'n_t_eq', equivalence: null },
};

// Like fractions only: in every level the water, the target and all choices
// share ONE denominator, so the answer is found by counting equal parts.
//
// Each level is a request from the fish (as in a customer order): `ask.amount` is the water it
// needs (the big amount chip), `ask.text` the rest of its line. `hint` is the targeted
// second-miss hint. Choices always include the two classic slips: the target itself and the
// water already in the tank. Denominators stay at 9 or less so the scale on the glass reads.
export const LEVELS = [
  {
    id: 1, key: 'leaky', name: 'The Leaky Tank', bg: 'level1',
    current: '1/5', target: '4/5', action: 'add',
    options: ['1/5', '3/5', '4/5', '5/5'], answer: '3/5',
    mechanism: 'goldenValve',
    ask: { amount: '4/5', text: 'of water, please!' },
    hint: 'Count the parts from 1/5 up to 4/5.',
    learning: 'Adding fifths: 1/5 + 3/5 = 4/5.',
    vo: { question: 'n_q_1', equation: 'eq_1', equivalence: null },
  },
  {
    id: 2, key: 'overflow', name: 'The Overflow Tank', bg: 'level2',
    current: '5/6', target: '1/6', action: 'drain',
    options: ['1/6', '3/6', '4/6', '5/6'], answer: '4/6',
    mechanism: 'lowerGate',
    ask: { amount: '1/6', text: 'Too much water!' },
    hint: 'Count the parts from 5/6 down to 1/6.',
    learning: 'Subtracting sixths: 5/6 - 4/6 = 1/6.',
    vo: { question: 'n_q_2', equation: 'eq_2', equivalence: null },
  },
  {
    id: 3, key: 'triple', name: 'The Triple Tank', bg: 'level3',
    current: '2/7', target: '6/7', action: 'add',
    options: ['2/7', '4/7', '5/7', '6/7'], answer: '4/7',
    mechanism: 'floatLever',
    ask: { amount: '6/7', text: 'of water, please!' },
    hint: 'Count the parts from 2/7 up to 6/7.',
    learning: 'Adding sevenths: 2/7 + 4/7 = 6/7.',
    vo: { question: 'n_q_3', equation: 'eq_3', equivalence: null },
  },
  {
    id: 4, key: 'pressure', name: 'The Pressure Tank', bg: 'level4',
    current: '7/8', target: '2/8', action: 'drain',
    options: ['2/8', '3/8', '5/8', '7/8'], answer: '5/8',
    mechanism: 'pressureGauge',
    ask: { amount: '2/8', text: 'Too much water!' },
    hint: 'Count the parts from 7/8 down to 2/8.',
    learning: 'Subtracting eighths: 7/8 - 5/8 = 2/8.',
    vo: { question: 'n_q_4', equation: 'eq_4', equivalence: null },
  },
  {
    id: 5, key: 'reservoir', name: 'The Forgotten Reservoir', bg: 'level5',
    current: '2/9', target: '7/9', action: 'add',
    options: ['2/9', '5/9', '6/9', '7/9'], answer: '5/9',
    mechanism: 'floatingPlatform',
    ask: { amount: '7/9', text: 'of water, please!' },
    hint: 'Count the parts from 2/9 up to 7/9.',
    learning: 'Adding ninths: 2/9 + 5/9 = 7/9.',
    vo: { question: 'n_q_5', equation: 'eq_5', equivalence: null },
  },
  {
    id: 6, key: 'factory', name: 'The Valve Factory', bg: 'level6',
    current: '3/3', target: '1/3', action: 'drain',
    options: ['1/3', '2/3', '3/3'], answer: '2/3',
    mechanism: 'valveChain',
    ask: { amount: '1/3', text: 'The tank is too full!' },
    hint: 'Count the parts from 3/3 down to 1/3.',
    learning: 'Subtracting thirds from a whole: 3/3 - 2/3 = 1/3.',
    vo: { question: 'n_q_6', equation: 'eq_6', equivalence: null },
  },
  {
    id: 7, key: 'station', name: 'The Deep Underground Station', bg: 'level7',
    current: '1/6', target: '4/6', action: 'add',
    options: ['1/6', '2/6', '3/6', '4/6'], answer: '3/6',
    mechanism: 'waterLift',
    ask: { amount: '4/6', text: 'Too little water!' },
    hint: 'Count the parts from 1/6 up to 4/6.',
    learning: 'Adding sixths: 1/6 + 3/6 = 4/6.',
    vo: { question: 'n_q_7', equation: 'eq_7', equivalence: null },
  },
  {
    id: 8, key: 'oceangate', name: 'The Final Ocean Gate', bg: 'level8',
    current: '9/9', target: '2/9', action: 'drain',
    options: ['2/9', '7/9', '8/9', '9/9'], answer: '7/9',
    mechanism: 'floodgate',
    ask: { amount: '2/9', text: 'Last gate! Too much water!' },
    hint: 'Count the parts from 9/9 down to 2/9.',
    learning: 'Subtracting ninths on your own: 9/9 - 7/9 = 2/9.',
    vo: { question: 'n_q_8', equation: 'eq_8', equivalence: null },
  },
];

export const ALL_STAGES = [TUTORIAL, ...LEVELS];
