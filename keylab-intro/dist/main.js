(() => {
  'use strict';

  const root = document.documentElement;
  root.classList.remove('no-js');
  root.classList.add('js');

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  const carousel = document.querySelector('.hero-carousel');
  const viewport = carousel?.querySelector('.carousel-viewport');
  const track = carousel?.querySelector('.carousel-track');
  const slides = carousel ? Array.from(carousel.querySelectorAll('[data-slide]')) : [];
  const paginationButtons = carousel ? Array.from(carousel.querySelectorAll('[data-slide-to]')) : [];
  const previousButton = carousel?.querySelector('[data-previous]');
  const nextButton = carousel?.querySelector('[data-next]');
  const autoplayButton = carousel?.querySelector('[data-autoplay]');
  const autoplayLabel = carousel?.querySelector('[data-autoplay-label]');
  const currentSlideLabel = carousel?.querySelector('[data-current-slide]');

  if (!carousel || !viewport || slides.length === 0) {
    document.querySelectorAll('.reveal').forEach((element) => element.classList.add('is-visible'));
    return;
  }

  const AUTOPLAY_DELAY = 7000;
  const SWIPE_THRESHOLD = 48;
  const slideVideos = slides.map((slide) => slide.querySelector('video'));
  let activeIndex = 0;
  let autoplayEnabled = !motionQuery.matches;
  let timerId = null;
  let isInView = true;
  let isHovering = false;
  let hasFocus = false;
  let pointerStart = null;
  let pointerId = null;

  const isDocumentVisible = () => !document.hidden;
  const twoDigits = (value) => String(value).padStart(2, '0');

  function clearAutoplayTimer() {
    if (timerId !== null) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  }

  function canAnimate() {
    return autoplayEnabled &&
      !motionQuery.matches &&
      isInView &&
      isDocumentVisible() &&
      !isHovering &&
      !hasFocus;
  }

  function updateAutoplayButton() {
    if (!autoplayButton || !autoplayLabel) return;

    if (motionQuery.matches) {
      autoplayButton.disabled = true;
      autoplayButton.setAttribute('aria-pressed', 'true');
      autoplayButton.setAttribute('aria-label', '已根据减少动态效果偏好停用自动轮播');
      autoplayLabel.textContent = '自动轮播已停用';
      return;
    }

    autoplayButton.disabled = false;
    autoplayButton.setAttribute('aria-pressed', String(!autoplayEnabled));
    autoplayButton.setAttribute('aria-label', autoplayEnabled ? '暂停自动轮播' : '继续自动轮播');
    autoplayLabel.textContent = autoplayEnabled ? '暂停自动轮播' : '继续自动轮播';
  }

  function pauseVideo(video) {
    if (video && !video.paused) video.pause();
  }

  function playActiveVideo() {
    const video = slideVideos[activeIndex];
    if (!video || motionQuery.matches || !isInView || !isDocumentVisible() || isHovering || hasFocus) {
      return;
    }

    if (video.readyState === 0 && video.preload === 'none') {
      video.load();
    }

    try {
      const playRequest = video.play();
      if (playRequest && typeof playRequest.catch === 'function') {
        playRequest.catch(() => {
          // Autoplay can be blocked by browser policy; the poster and controls remain usable.
        });
      }
    } catch {
      // Older browsers may throw synchronously; no further action is required.
    }
  }

  function scheduleAutoplay() {
    clearAutoplayTimer();
    if (!canAnimate()) return;

    timerId = window.setTimeout(() => {
      timerId = null;
      if (canAnimate()) showSlide(activeIndex + 1, false);
    }, AUTOPLAY_DELAY);
  }

  function synchronizePlayback() {
    slideVideos.forEach((video, index) => {
      if (index !== activeIndex || !isInView || !isDocumentVisible() || isHovering || hasFocus || motionQuery.matches) {
        pauseVideo(video);
      }
    });

    if (isInView && isDocumentVisible() && !isHovering && !hasFocus && !motionQuery.matches) {
      playActiveVideo();
    }

    scheduleAutoplay();
  }

  function setSlideInteractivity(slide, isActive) {
    slide.classList.toggle('is-active', isActive);
    slide.setAttribute('aria-hidden', String(!isActive));
    slide.inert = !isActive;

    const focusableElements = slide.querySelectorAll('a, button, input, select, textarea, [tabindex]');
    focusableElements.forEach((element) => {
      if (!isActive) {
        if (element.hasAttribute('tabindex')) {
          element.dataset.carouselTabindex = element.getAttribute('tabindex');
        } else {
          element.dataset.carouselTabindex = '';
        }
        element.setAttribute('tabindex', '-1');
      } else if (Object.prototype.hasOwnProperty.call(element.dataset, 'carouselTabindex')) {
        const previousTabindex = element.dataset.carouselTabindex;
        if (previousTabindex === '') {
          element.removeAttribute('tabindex');
        } else {
          element.setAttribute('tabindex', previousTabindex);
        }
        delete element.dataset.carouselTabindex;
      }
    });
  }

  function showSlide(requestedIndex, manual = true) {
    const nextIndex = (requestedIndex + slides.length) % slides.length;

    if (manual) {
      autoplayEnabled = false;
      clearAutoplayTimer();
      updateAutoplayButton();
    }

    slideVideos.forEach((video, index) => {
      if (index !== nextIndex) {
        pauseVideo(video);
      }
    });

    activeIndex = nextIndex;
    if (track) track.style.transform = 'translate3d(-' + activeIndex * 100 + '%, 0, 0)';
    slides.forEach((slide, index) => setSlideInteractivity(slide, index === activeIndex));

    paginationButtons.forEach((button, index) => {
      const isCurrent = index === activeIndex;
      button.setAttribute('aria-current', String(isCurrent));
      button.tabIndex = isCurrent ? 0 : -1;
    });

    if (currentSlideLabel) currentSlideLabel.textContent = twoDigits(activeIndex + 1);
    synchronizePlayback();
  }

  previousButton?.addEventListener('click', () => showSlide(activeIndex - 1));
  nextButton?.addEventListener('click', () => showSlide(activeIndex + 1));

  paginationButtons.forEach((button, index) => {
    button.addEventListener('click', () => showSlide(index));
    button.addEventListener('keydown', (event) => {
      let targetIndex = null;
      if (event.key === 'ArrowRight') targetIndex = (index + 1) % paginationButtons.length;
      if (event.key === 'ArrowLeft') targetIndex = (index - 1 + paginationButtons.length) % paginationButtons.length;
      if (event.key === 'Home') targetIndex = 0;
      if (event.key === 'End') targetIndex = paginationButtons.length - 1;
      if (targetIndex === null) return;

      event.preventDefault();
      event.stopPropagation();
      showSlide(targetIndex);
      paginationButtons[targetIndex]?.focus();
    });
  });

  autoplayButton?.addEventListener('click', () => {
    autoplayEnabled = !autoplayEnabled;
    updateAutoplayButton();
    synchronizePlayback();
  });

  carousel.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    if (event.target.closest('.pagination')) return;

    event.preventDefault();
    showSlide(activeIndex + (event.key === 'ArrowRight' ? 1 : -1));
  });

  carousel.addEventListener('pointerenter', (event) => {
    if (event.pointerType === 'touch') return;
    isHovering = true;
    synchronizePlayback();
  });

  carousel.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'touch') return;
    isHovering = false;
    pointerStart = null;
    pointerId = null;
    synchronizePlayback();
  });

  carousel.addEventListener('focusin', () => {
    hasFocus = true;
    synchronizePlayback();
  });

  carousel.addEventListener('focusout', () => {
    window.requestAnimationFrame(() => {
      hasFocus = carousel.contains(document.activeElement);
      synchronizePlayback();
    });
  });

  viewport.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (event.target.closest('a, button')) return;
    pointerStart = { x: event.clientX, y: event.clientY };
    pointerId = event.pointerId;
  });

  viewport.addEventListener('pointerup', (event) => {
    if (!pointerStart || event.pointerId !== pointerId) return;

    const deltaX = event.clientX - pointerStart.x;
    const deltaY = event.clientY - pointerStart.y;
    pointerStart = null;
    pointerId = null;

    if (Math.abs(deltaX) >= SWIPE_THRESHOLD && Math.abs(deltaX) > Math.abs(deltaY) * 1.25) {
      showSlide(activeIndex + (deltaX < 0 ? 1 : -1));
    }
  });

  viewport.addEventListener('pointercancel', () => {
    pointerStart = null;
    pointerId = null;
  });

  viewport.addEventListener('lostpointercapture', () => {
    pointerStart = null;
    pointerId = null;
  });

  document.addEventListener('visibilitychange', synchronizePlayback);

  slideVideos.forEach((video, index) => {
    if (!video) return;
    const status = slides[index].querySelector('[data-media-status]');
    const showMediaError = () => {
      if (status) status.hidden = false;
    };

    video.addEventListener('error', showMediaError);
    video.addEventListener('loadeddata', () => {
      if (status) status.hidden = true;
    });
    video.querySelector('source')?.addEventListener('error', showMediaError);
    video.addEventListener('stalled', () => {
      if (video.error) showMediaError();
    });
    const detectEarlyFailure = () => {
      if (video.error || video.networkState === 3) showMediaError();
    };
    detectEarlyFailure();
    window.setTimeout(detectEarlyFailure, 0);
  });

  const handleMotionPreference = () => {
    if (motionQuery.matches) {
      autoplayEnabled = false;
      clearAutoplayTimer();
      slideVideos.forEach(pauseVideo);
      document.querySelectorAll('.reveal').forEach((element) => element.classList.add('is-visible'));
    }
    updateAutoplayButton();
    synchronizePlayback();
  };

  if (typeof motionQuery.addEventListener === 'function') {
    motionQuery.addEventListener('change', handleMotionPreference);
  } else if (typeof motionQuery.addListener === 'function') {
    motionQuery.addListener(handleMotionPreference);
  }

  if ('IntersectionObserver' in window) {
    const carouselObserver = new IntersectionObserver((entries) => {
      const entry = entries[0];
      isInView = entry.isIntersecting && entry.intersectionRatio >= 0.15;
      synchronizePlayback();
    }, { threshold: [0, 0.15, 0.5] });
    carouselObserver.observe(viewport);

    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });

    if (!motionQuery.matches) {
      document.querySelectorAll('.reveal').forEach((element) => revealObserver.observe(element));
    } else {
      document.querySelectorAll('.reveal').forEach((element) => element.classList.add('is-visible'));
    }
  } else {
    document.querySelectorAll('.reveal').forEach((element) => element.classList.add('is-visible'));
  }

  showSlide(0, false);
  updateAutoplayButton();
})();
