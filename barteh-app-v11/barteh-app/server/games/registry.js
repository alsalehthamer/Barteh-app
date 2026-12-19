const Tarneeb61Engine = require('./tarneeb61');
const TrixEngine = require('./trix');
const Tarneeb41Engine = require('./tarneeb41');

module.exports = {
  tarneeb61_team: { id: 'tarneeb61_team', name: 'طرنيب 61 (شراكة)', players: 4, create: (onUpdate, opts) => new Tarneeb61Engine(onUpdate, 'team', opts) },
  tarneeb61_solo: { id: 'tarneeb61_solo', name: 'طرنيب 61 (فردي)', players: 4, create: (onUpdate, opts) => new Tarneeb61Engine(onUpdate, 'solo', opts) },
  tarneeb61: { id: 'tarneeb61', name: 'طرنيب 61 (شراكة)', players: 4, create: (onUpdate, opts) => new Tarneeb61Engine(onUpdate, 'team', opts) },
  tarneeb41_team: { id: 'tarneeb41_team', name: 'الواحد وأربعين 41 (شراكة)', players: 4, create: (onUpdate, opts) => new Tarneeb41Engine(onUpdate, 'team', opts) },
  tarneeb41_solo: { id: 'tarneeb41_solo', name: 'الواحد وأربعين 41 (فردي)', players: 4, create: (onUpdate, opts) => new Tarneeb41Engine(onUpdate, 'solo', opts) },
  trix_team: { id: 'trix_team', name: 'تريكس (شراكة)', players: 4, create: (onUpdate, opts) => new TrixEngine(onUpdate, 'team', opts) },
  trix_solo: { id: 'trix_solo', name: 'تريكس (فردي)', players: 4, create: (onUpdate, opts) => new TrixEngine(onUpdate, 'solo', opts) },
  trix: { id: 'trix', name: 'تريكس (فردي)', players: 4, create: (onUpdate, opts) => new TrixEngine(onUpdate, 'solo', opts) }
};
