import { Directive, HostListener, Input } from '@angular/core';

@Directive({
  selector: 'img[appImageFallback]',
  standalone: true
})
export class ImageFallbackDirective {
  @Input() appImageFallback = 'assets/logo/logoApp.png';

  @HostListener('error', ['$event'])
  handleImageError(event: Event): void {
    const image = event.currentTarget;
    if (!(image instanceof HTMLImageElement)) {
      return;
    }

    if (image.getAttribute('src') === this.appImageFallback) {
      image.hidden = true;
      return;
    }
    image.src = this.appImageFallback;
  }
}
