
       const audio = document.getElementById('audio');
        const playBtn = document.getElementById('playBtn');
        const playIcon = document.getElementById('playIcon');
        const volumeSlider = document.getElementById('volumeSlider');

        audio.volume = 0.5;

        playBtn.addEventListener('click', () => {
            if (audio.paused) {
                audio.play();
                playIcon.textContent = '⏸';
            } else {
                audio.pause();
                playIcon.textContent = '▶';
            }
        });

        volumeSlider.addEventListener('input', (e) => {
            audio.volume = e.target.value / 100;
        });

        document.body.addEventListener('click', () => {
    if (audio.paused && audio.currentTime === 0) {
        audio.play();
        playIcon.textContent = '⏸';
    }
}, { once: true });