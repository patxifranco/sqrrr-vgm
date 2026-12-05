const GLIDE = 1 / (0.03 * sampleRate);
const CATCH = 1 / sampleRate;
const JUMP = 0.75 * sampleRate;

class Scratch extends AudioWorkletProcessor {
  constructor() {
    super();
    this.channels = null;
    this.pos = 0;
    this.rate = 0;
    this.target = 0;
    this.error = 0;
    this.port.onmessage = ({ data }) => {
      if (data.channels || data.stop) {
        this.channels = data.channels || null;
        this.over = !!data.stop;
        return;
      }
      this.target = data.rate;
      this.error = data.pos * sampleRate - this.pos;
      if (Math.abs(this.error) > JUMP) {
        this.pos += this.error;
        this.error = 0;
      }
    };
  }

  process(inputs, outputs) {
    const out = outputs[0];
    const data = this.channels;
    if (!data) return !this.over;
    const length = data[0].length;
    for (let i = 0; i < out[0].length; i++) {
      this.rate += (this.target - this.rate) * GLIDE;
      const fix = this.error * CATCH;
      this.error -= fix;
      this.pos += this.rate + fix;
      const a = Math.floor(this.pos);
      const k = this.pos - a;
      for (let c = 0; c < out.length; c++) {
        const samples = data[c % data.length];
        out[c][i] = a >= 0 && a + 1 < length ? samples[a] + (samples[a + 1] - samples[a]) * k : 0;
      }
    }
    return true;
  }
}

registerProcessor('scratch', Scratch);
