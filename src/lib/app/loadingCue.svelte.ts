export const LOADING_CUE_DELAY = 180;

export class LoadingCue {
  visible = $state(false);
  #timer: ReturnType<typeof setTimeout> | null = null;

  update(loading: boolean): void {
    if (!loading) {
      this.clear();
      return;
    }
    if (this.#timer === null && !this.visible) {
      this.#timer = setTimeout(() => {
        this.#timer = null;
        this.visible = true;
      }, LOADING_CUE_DELAY);
    }
  }

  clear(): void {
    if (this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
    this.visible = false;
  }
}
