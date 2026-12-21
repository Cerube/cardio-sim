/**
 * CardioSim - Extensible Rhythm Registry
 * Allows Normal Sinus Rhythm and future pathological rhythms (AFib, AV Blocks,
 * Bundle Branch Blocks, PVC, VT, SVT, WPW, etc.) to register with a unified interface.
 */
(function (global) {
  'use strict';

  const CardioSim = (global.CardioSim = global.CardioSim || {});

  const rhythms = new Map();
  const order = [];

  const RhythmRegistry = {
    register(rhythmDef) {
      if (!rhythmDef || !rhythmDef.id) {
        throw new Error('Rhythm definition must have a unique id.');
      }
      if (!rhythms.has(rhythmDef.id)) {
        order.push(rhythmDef.id);
      }
      rhythms.set(rhythmDef.id, rhythmDef);
    },

    get(id) {
      return rhythms.get(id) || null;
    },

    getAll() {
      return order.map((id) => rhythms.get(id));
    },

    getDefault() {
      return order.length ? rhythms.get(order[0]) : null;
    }
  };

  CardioSim.RhythmRegistry = RhythmRegistry;
})(window);
