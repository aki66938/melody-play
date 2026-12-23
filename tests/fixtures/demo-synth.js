// 原创测试曲《折返点》，只给自动测试用，不进入游戏。十二小节，每小节十六格。lead 仅用于事后核对。
export function demo() {
  const sr = 22050, bpm = 120, step = 15 / bpm, tau = Math.PI * 2;
  const pcm = new Float32Array(Math.ceil((192 * step + 0.85) * sr));
  const solo = new Float32Array(pcm.length), lead = [];
  const { sin, exp, min, max } = Math;
  const hz = n => 440 * 2 ** ((n - 69) / 12);
  let seed = 73931;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  function play(start, len, fn, bus = pcm) {
    const first = Math.round(start * step * sr);
    const count = min(bus.length - first, Math.floor(len * sr));
    for (let i = 0; i < count; ++i) {
      bus[first + i] += fn(i / sr) * min(1, (count - i) / (sr * .008));
    }
  }
  // 每组三个数依次是格位、音高、时值。第二段把动机下移，最后四小节向上展开。
  const melody = [
    [1,66,2, 3,74,3, 6,73,1, 7,71,4, 12,69,2, 14,66,2],
    [0,67,3, 3,71,2, 6,69,2, 9,66,2, 11,62,1, 12,67,3],
    [0,66,2, 2,69,1, 3,76,4, 8,74,2, 10,69,2, 13,73,2],
    [0,76,3, 3,73,3, 6,69,1, 7,71,5, 14,69,1, 15,68,1],
    [0,66,3, 3,62,2, 6,61,1, 7,59,3, 10,62,2, 13,66,2],
    [0,67,2, 2,64,1, 3,71,4, 8,69,1, 9,67,1, 10,66,2, 12,64,3],
    [1,62,2, 3,69,3, 6,67,2, 8,71,3, 11,74,2, 13,76,2],
    [0,78,3, 4,76,2, 6,73,2, 8,70,5],
    [1,71,2, 3,79,3, 6,78,1, 7,74,4, 12,71,2, 14,69,2],
    [0,73,3, 3,76,2, 6,74,2, 9,71,2, 11,69,1, 12,76,3],
    [0,78,2, 2,74,1, 3,81,4, 8,78,2, 10,76,1, 11,73,1, 12,71,3],
    [0,69,3, 3,76,2, 5,78,1, 6,74,10]
  ];
  function voice(at, note, length) {
    lead.push(at * step);
    const w = tau * hz(note), hold = length * step - .032;
    const level = (length >= 3 ? .33 : .292) * (note > 76 ? .88 : 1);
    play(at, hold + .145, t => {
      const env = min(1,t/.006) * (.62 + .38 * exp(-8*t)) * exp(-37*max(0,t-hold));
      const p = w*t + .13*sin(34*t)*min(1,t*4) - .36*exp(-74*t);
      const bright = .14 + .33*exp(-10*t);
      return level * env * (sin(p + bright*sin(2*p)) + .23*sin(2*p) + .095*sin(3*p));
    }, solo);
  }
  // 低音与和声分开配器，和声用短促的电琴音色。
  const harmony = [
    [35,50,54,57,61], [31,50,54,59,62], [38,52,54,57,62], [33,49,54,59,64],
    [35,50,54,57,61], [40,50,54,55,59], [31,50,55,59,64], [30,49,52,58,61],
    [31,50,54,57,59], [33,49,55,59,66], [35,50,54,57,61], [38,52,54,59,62]
  ];
  function keys(at, chord, duration, level) {
    chord.forEach((n, i) => {
      const w = tau * hz(n), d = duration * step;
      play(at + i*.042, d + .32, t => level * min(1,t/.016) * exp(-1.75*t-15*max(0,t-d))
        * (sin(w*t + .38*exp(-9*t)*sin(3*w*t)) + .29*sin(w*t*1.004+i)));
    });
  }
  function low(at, n, length) {
    const w = tau * hz(n), d = length * step - .03;
    play(at, d + .086, t => {
      const p = w*t - .16*exp(-46*t);
      return .21 * min(1,t/.009) * exp(-1.82*t-58*max(0,t-d))
        * (sin(p) + .32*sin(2*p) + .15*sin(3*p));
    });
  }
  function kick(at, gain = 1) {
    play(at, .36, t => gain * min(1,t/.0018) * (
      .47*exp(-13*t)*sin(tau*(51*t + 2.8*(1-exp(-47*t)))) + .103*noise()*exp(-300*t)));
  }
  function snare(at, level = 1) {
    let last = 0;
    play(at, .24, t => {
      const n = noise(), high = n - last*.64;
      last = n;
      const clap = exp(-34*t) + (t>.015 ? .69*exp(-26*(t-.015)) : 0);
      return level * min(1,t/.001) * (.159*exp(-33*t)*sin(tau*195*t) + .095*high*clap);
    });
  }
  function hat(at, amplitude, decay) {
    let a = 0, b = 0;
    play(at, 5/decay, t => {
      const x = noise(), h = x - 2*a + b;
      b = a; a = x;
      return amplitude * min(1,t/.001) * h * exp(-decay*t);
    });
  }
  melody.forEach((row, bar) => {
    const s = bar*16, [bass, ...chord] = harmony[bar];
    for (let j = 0; j < row.length; j += 3) voice(s+row[j],row[j+1],row[j+2]);
    const end = bar === 11, stop = end || bar === 7 ? 8 : 16;
    keys(s, chord, 5, .061);
    keys(s+6, chord, end ? 12 : 3, .043);
    if (stop === 16) keys(s+11, chord, 4, .048);
    low(s, bass, 3);
    low(s+3, bass+12, 2);
    low(s+6, bass, end ? 10 : 3);
    if (stop === 16) {
      low(s+10, bass+7, 2);
      low(s+13, bass+(bar%2 ? 0 : 12), 2);
    }
    for (let j = 0; j < stop; j += 4) {
      kick(s+j, j === 0 ? 1 : .88);
      if (j%8 === 4) snare(s+j);
      hat(s+j+.02,.019,89);
      hat(s+j+2,.035,j===10 || bar>=8 ? 25 : 54);
    }
    if (bar === 3 || bar === 7) {
      snare(s+13,.4); snare(s+14,.56); snare(s+15,.79);
    }
    if (end) kick(s+6);
  });
  const echo = Math.round(3*step*sr);
  let peak = 0;
  for (let i = 0; i < pcm.length; i++) {
    const wet = (solo[i-echo] || 0)*.136 + (solo[i-2*echo] || 0)*.054;
    pcm[i] = Math.tanh(1.34 * (pcm[i]+solo[i]+wet));
    peak = max(peak, Math.abs(pcm[i]));
  }
  for (let i = 0; i < pcm.length; i++) pcm[i] *= .87 / peak;
  return {pcm, sr, bpm, lead};
}
