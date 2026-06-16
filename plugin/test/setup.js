// Jest setup — runs before every test file.
import '@testing-library/jest-dom';

// jsdom doesn't implement EventSource; provide a controllable fake so render
// progress streaming can be driven deterministically in tests.
class FakeEventSource {
  static instances = [];

  constructor(url) {
    this.url = url;
    this.listeners = {};
    this.readyState = 0;
    FakeEventSource.instances.push(this);
  }

  addEventListener(type, cb) {
    (this.listeners[type] = this.listeners[type] || []).push(cb);
  }

  removeEventListener(type, cb) {
    this.listeners[type] = (this.listeners[type] || []).filter((f) => f !== cb);
  }

  // Test helper: dispatch a named event with a JSON-serialisable payload.
  emit(type, data) {
    const event = { data: typeof data === 'string' ? data : JSON.stringify(data) };
    (this.listeners[type] || []).forEach((cb) => cb(event));
  }

  close() {
    this.readyState = 2;
    this.closed = true;
  }

  static last() {
    return FakeEventSource.instances[FakeEventSource.instances.length - 1];
  }

  static reset() {
    FakeEventSource.instances = [];
  }
}

global.EventSource = FakeEventSource;
global.FakeEventSource = FakeEventSource;

beforeEach(() => {
  FakeEventSource.reset();
});
