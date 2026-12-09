import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ImageFallbackDirective } from './image-fallback.directive';

@Component({
  standalone: true,
  imports: [ImageFallbackDirective],
  template: '<img src="assets/missing.png" appImageFallback>'
})
class TestHostComponent {}

describe('ImageFallbackDirective', () => {
  let fixture: ComponentFixture<TestHostComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent]
    }).compileComponents();
    fixture = TestBed.createComponent(TestHostComponent);
    fixture.detectChanges();
  });

  it('replaces a broken image with the fallback and hides it if the fallback also fails', () => {
    const image = fixture.nativeElement.querySelector('img') as HTMLImageElement;
    image.dispatchEvent(new Event('error'));
    expect(image.getAttribute('src')).toBe('assets/logo/logoApp.png');

    image.dispatchEvent(new Event('error'));
    expect(image.hidden).toBeTrue();
  });
});
