// Everything needed to turn a song into notes. No page or audio API is used here,
// so the build can run the whole folder inside a worker.
import {quarterRate} from './engine.js';
import {fromMono,fromWave} from './arrange.js';

export {quarterRate,fromMono,fromWave};
// The build replaces this with the source of the bundled folder.
export const analysisSource=()=>'';
