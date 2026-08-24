const EventEmitter = require('events');

class EventBus extends EventEmitter {
  constructor() {
    super();
    // Increase max listeners default to avoid warnings in case of multiple sockets/listeners
    this.setMaxListeners(50);
  }
}

const eventService = new EventBus();

module.exports = eventService;
