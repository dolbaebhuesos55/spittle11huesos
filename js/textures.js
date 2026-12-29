const Textures = {
  images: {},
  loaded: {},

  manifest: {
    spittle11_head: 'textures/spittle11_head.png',
    chelovek_head1: 'textures/chelovek_head1.png',
    chelovek_head2: 'textures/chelovek_head2.png',
    jena: 'textures/jena.png',   // <-- исправлен регистр под твой файл
    gubka: 'textures/gubka.png'
  },

  loadAll() {
    const promises = Object.entries(this.manifest).map(([key, path]) => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          this.images[key] = img;
          this.loaded[key] = true;
          console.log(`[Textures] Загружено: ${path} (${img.width}x${img.height})`);
          resolve();
        };
        img.onerror = () => {
          console.error(`[Textures] НЕ НАЙДЕНО: ${path} — будет заглушка`);
          this.loaded[key] = false;
          this.images[key] = null;
          resolve();
        };
        img.src = path;
      });
    });
    return Promise.all(promises);
  },

  get(key) {
    return this.images[key] || null;
  }
};
