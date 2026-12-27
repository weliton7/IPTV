import { describe, expect, it } from 'vitest';
import { createImageScheduler } from './imageLoader';

describe('createImageScheduler', () => {
  it('nunca mantém mais de 6 downloads simultâneos', async () => {
    const scheduler = createImageScheduler(6);
    let active = 0;
    let peak = 0;
    const releases: Array<() => void> = [];

    const tasks = Array.from({ length: 10 }, (_, index) =>
      scheduler.schedule(
        () =>
          new Promise<number>((resolve) => {
            active += 1;
            peak = Math.max(peak, active);
            releases.push(() => {
              active -= 1;
              resolve(index);
            });
          })
      )
    );

    await Promise.resolve();
    expect(active).toBe(6);
    expect(peak).toBe(6);

    let released = 0;
    while (released < tasks.length) {
      const release = releases.shift();
      if (!release) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        continue;
      }
      release();
      released += 1;
      await new Promise((resolve) => setTimeout(resolve, 0));
    }
    await expect(Promise.all(tasks)).resolves.toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(peak).toBe(6);
    expect(active).toBe(0);
  });

  it('libera a vaga quando uma imagem falha', async () => {
    const scheduler = createImageScheduler(1);
    const failing = scheduler.schedule(() => Promise.reject(new Error('sem CORS')));
    const next = scheduler.schedule(() => Promise.resolve('ok'));

    await expect(failing).rejects.toThrow('sem CORS');
    await expect(next).resolves.toBe('ok');
  });
});
