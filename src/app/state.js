// One round of play, shared by the modules in this folder.
// song: {id,title,kind:'builtin'|'mine',boards,chartName}
export const st={
  song:null,clip:null,analysis:null,       // what is loaded
  level:'normal',seed:0,notes:[],actions:[],plan:null, // the chart on screen
  judge:null,book:null,                     // input judge and score keeper
  empty:false,                              // nothing to play yet: the page asks for a first song
  busy:true,starting:false,playing:false,done:false,pre:true,
  position:-1.5,shift:0,                    // song time while stopped, chart offset
  lead:1.45,limit:3,tempoOverview:'',
  ai:0,si:0,                                // next automatic key and next scheduled sound
  feedback:[],lights:{},played:[],errors:[],
  paidUntil:-1,payout:'',lastRead:''
};
// Set once by main.js: stage, results panel and ranking.
export const views={stage:null,results:null,ranks:null,lab:null};
