import { CHURCHES } from './landmarks-new/churches.js';
import { SITE_IDS } from './landmarks-new/ids.js';
// Buildings modelled by landmarks-new: the generic builder leaves these out.
export default [...SITE_IDS, ...CHURCHES.flatMap(c => [c.id, ...(c.also ?? [])])];
