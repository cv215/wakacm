import { Component, ElementRef, effect, inject, input } from '@angular/core';
import bi_activity from 'bootstrap-icons/icons/activity.svg';
import bi_arrow_n90deg_left from 'bootstrap-icons/icons/arrow-90deg-left.svg';
import bi_arrow_n90deg_right from 'bootstrap-icons/icons/arrow-90deg-right.svg';
import bi_arrow_clockwise from 'bootstrap-icons/icons/arrow-clockwise.svg';
import bi_arrow_down_up from 'bootstrap-icons/icons/arrow-down-up.svg';
import bi_arrow_left from 'bootstrap-icons/icons/arrow-left.svg';
import bi_arrow_repeat from 'bootstrap-icons/icons/arrow-repeat.svg';
import bi_arrow_return_left from 'bootstrap-icons/icons/arrow-return-left.svg';
import bi_arrow_right from 'bootstrap-icons/icons/arrow-right.svg';
import bi_arrow_up from 'bootstrap-icons/icons/arrow-up.svg';
import bi_arrow_up_right from 'bootstrap-icons/icons/arrow-up-right.svg';
import bi_arrows_fullscreen from 'bootstrap-icons/icons/arrows-fullscreen.svg';
import bi_backpack from 'bootstrap-icons/icons/backpack.svg';
import bi_bag from 'bootstrap-icons/icons/bag.svg';
import bi_bank from 'bootstrap-icons/icons/bank.svg';
import bi_bank2 from 'bootstrap-icons/icons/bank2.svg';
import bi_bell from 'bootstrap-icons/icons/bell.svg';
import bi_bicycle from 'bootstrap-icons/icons/bicycle.svg';
import bi_box from 'bootstrap-icons/icons/box.svg';
import bi_box_arrow_right from 'bootstrap-icons/icons/box-arrow-right.svg';
import bi_buildings from 'bootstrap-icons/icons/buildings.svg';
import bi_camera from 'bootstrap-icons/icons/camera.svg';
import bi_camera_fill from 'bootstrap-icons/icons/camera-fill.svg';
import bi_capsule from 'bootstrap-icons/icons/capsule.svg';
import bi_car_front from 'bootstrap-icons/icons/car-front.svg';
import bi_cart from 'bootstrap-icons/icons/cart.svg';
import bi_check_lg from 'bootstrap-icons/icons/check-lg.svg';
import bi_chevron_right from 'bootstrap-icons/icons/chevron-right.svg';
import bi_clock from 'bootstrap-icons/icons/clock.svg';
import bi_clock_history from 'bootstrap-icons/icons/clock-history.svg';
import bi_compass from 'bootstrap-icons/icons/compass.svg';
import bi_copy from 'bootstrap-icons/icons/copy.svg';
import bi_crosshair from 'bootstrap-icons/icons/crosshair.svg';
import bi_dash_lg from 'bootstrap-icons/icons/dash-lg.svg';
import bi_download from 'bootstrap-icons/icons/download.svg';
import bi_envelope from 'bootstrap-icons/icons/envelope.svg';
import bi_exclamation_circle from 'bootstrap-icons/icons/exclamation-circle.svg';
import bi_exclamation_triangle from 'bootstrap-icons/icons/exclamation-triangle.svg';
import bi_eye from 'bootstrap-icons/icons/eye.svg';
import bi_eye_slash from 'bootstrap-icons/icons/eye-slash.svg';
import bi_flag from 'bootstrap-icons/icons/flag.svg';
import bi_fork_knife from 'bootstrap-icons/icons/fork-knife.svg';
import bi_fuel_pump from 'bootstrap-icons/icons/fuel-pump.svg';
import bi_gear from 'bootstrap-icons/icons/gear.svg';
import bi_geo_alt from 'bootstrap-icons/icons/geo-alt.svg';
import bi_grid_1x2 from 'bootstrap-icons/icons/grid-1x2.svg';
import bi_heart from 'bootstrap-icons/icons/heart.svg';
import bi_hospital from 'bootstrap-icons/icons/hospital.svg';
import bi_house_heart from 'bootstrap-icons/icons/house-heart.svg';
import bi_house_door_fill from 'bootstrap-icons/icons/house-door-fill.svg';
import bi_journal_text from 'bootstrap-icons/icons/journal-text.svg';
import bi_key from 'bootstrap-icons/icons/key.svg';
import bi_layers from 'bootstrap-icons/icons/layers.svg';
import bi_list from 'bootstrap-icons/icons/list.svg';
import bi_lock from 'bootstrap-icons/icons/lock.svg';
import bi_map from 'bootstrap-icons/icons/map.svg';
import bi_moon_stars from 'bootstrap-icons/icons/moon-stars.svg';
import bi_mortarboard from 'bootstrap-icons/icons/mortarboard.svg';
import bi_people from 'bootstrap-icons/icons/people.svg';
import bi_person from 'bootstrap-icons/icons/person.svg';
import bi_person_walking from 'bootstrap-icons/icons/person-walking.svg';
import bi_phone_flip from 'bootstrap-icons/icons/phone-flip.svg';
import bi_pin_map from 'bootstrap-icons/icons/pin-map.svg';
import bi_plus_lg from 'bootstrap-icons/icons/plus-lg.svg';
import bi_question_circle from 'bootstrap-icons/icons/question-circle.svg';
import bi_record_circle from 'bootstrap-icons/icons/record-circle.svg';
import bi_scooter from 'bootstrap-icons/icons/scooter.svg';
import bi_search from 'bootstrap-icons/icons/search.svg';
import bi_send from 'bootstrap-icons/icons/send.svg';
import bi_share from 'bootstrap-icons/icons/share.svg';
import bi_shield from 'bootstrap-icons/icons/shield.svg';
import bi_shield_check from 'bootstrap-icons/icons/shield-check.svg';
import bi_shield_exclamation from 'bootstrap-icons/icons/shield-exclamation.svg';
import bi_shop from 'bootstrap-icons/icons/shop.svg';
import bi_signpost from 'bootstrap-icons/icons/signpost.svg';
import bi_signpost_split from 'bootstrap-icons/icons/signpost-split.svg';
import bi_sliders from 'bootstrap-icons/icons/sliders.svg';
import bi_star from 'bootstrap-icons/icons/star.svg';
import bi_star_fill from 'bootstrap-icons/icons/star-fill.svg';
import bi_sun from 'bootstrap-icons/icons/sun.svg';
import bi_taxi_front from 'bootstrap-icons/icons/taxi-front.svg';
import bi_telephone from 'bootstrap-icons/icons/telephone.svg';
import bi_toggle_on from 'bootstrap-icons/icons/toggle-on.svg';
import bi_trash3 from 'bootstrap-icons/icons/trash3.svg';
import bi_volume_mute from 'bootstrap-icons/icons/volume-mute.svg';
import bi_volume_up from 'bootstrap-icons/icons/volume-up.svg';
import bi_water from 'bootstrap-icons/icons/water.svg';
import bi_wifi_off from 'bootstrap-icons/icons/wifi-off.svg';
import bi_wrench from 'bootstrap-icons/icons/wrench.svg';
import bi_x_lg from 'bootstrap-icons/icons/x-lg.svg';
import { customCategories } from '../core/category-registry';

/**
 * Icônes Bootstrap Icons (licence MIT), importées comme texte SVG : seules celles listées ici entrent dans le site.
 * Les noms de gauche restent ceux du site (et des catégories enregistrées en base) ; les icônes de droite sont celles
 * de https://icons.getbootstrap.com.
 */
const ICONS = {
  'arrow-left': bi_arrow_left, 'arrow-right': bi_arrow_right, 'arrow-up': bi_arrow_up, swap: bi_arrow_down_up, bell: bi_bell,
  bike: bi_bicycle, building: bi_buildings, car: bi_car_front, taxi: bi_taxi_front, check: bi_check_lg, chevron: bi_chevron_right,
  alert: bi_exclamation_circle, origin: bi_record_circle, help: bi_question_circle, clock: bi_clock, mail: bi_envelope,
  compass: bi_compass, left: bi_arrow_n90deg_left, right: bi_arrow_n90deg_right, download: bi_download, expand: bi_arrows_fullscreen,
  flag: bi_flag, heart: bi_heart, history: bi_clock_history, landmark: bi_bank, layers: bi_layers, dashboard: bi_grid_1x2,
  locate: bi_crosshair, logout: bi_box_arrow_right, map: bi_map, pin: bi_geo_alt, 'pin-plus': bi_pin_map, menu: bi_list, minus: bi_dash_lg,
  moon: bi_moon_stars, moto: bi_scooter, phone: bi_telephone, plus: bi_plus_lg, refresh: bi_arrow_clockwise, roundabout: bi_arrow_repeat,
  route: bi_signpost_split, search: bi_search, send: bi_send, settings: bi_gear, share: bi_share, shield: bi_shield,
  'shield-alert': bi_shield_exclamation, ferry: bi_water, star: bi_star, 'star-fill': bi_star_fill, sun: bi_sun, trash: bi_trash3,
  warning: bi_exclamation_triangle, uturn: bi_arrow_return_left, user: bi_person, users: bi_people, volume: bi_volume_up,
  mute: bi_volume_mute, offline: bi_wifi_off, close: bi_x_lg, cube: bi_box, walk: bi_person_walking, activity: bi_activity,
  log: bi_journal_text, sliders: bi_sliders, toggle: bi_toggle_on, camera: bi_camera, key: bi_key, 'arrow-up-right': bi_arrow_up_right,
  eye: bi_eye, 'eye-off': bi_eye_slash, lock: bi_lock, 'shield-check': bi_shield_check, bed: bi_house_heart, home: bi_house_door_fill, castle: bi_bank2,
  fuel: bi_fuel_pump, graduation: bi_mortarboard, hospital: bi_hospital, pill: bi_capsule, school: bi_backpack, bag: bi_bag, cart: bi_cart,
  signpost: bi_signpost, store: bi_shop, utensils: bi_fork_knife, wrench: bi_wrench, copy: bi_copy, 'switch-camera': bi_phone_flip,
  aperture: bi_camera_fill,
} satisfies Record<string, string>;

export type IconName = keyof typeof ICONS;

/** Icône de chaque type de lieu, comme `categoryIcon` de l'application. */
export const categoryIcon = (category: string): IconName =>
  (({
    PHARMACY: 'pill', HOSPITAL: 'hospital', FUEL: 'fuel', RESTAURANT: 'utensils', HOTEL: 'bed', MARKET: 'store',
    SUPERMARKET: 'cart', SHOP: 'bag', GARAGE: 'wrench', SCHOOL: 'school', UNIVERSITY: 'graduation', CHIEFDOM: 'castle',
    CROSSROADS: 'signpost', ADMINISTRATION: 'landmark', MONUMENT: 'landmark', TOURISM: 'camera', STREET: 'route',
    CITY: 'building', HOME: 'home',
  }) as Record<string, IconName>)[category] ?? customIcon(category);

const customIcon = (category: string): IconName => {
  const icon = customCategories()[category]?.icon;
  return icon && icon in ICONS ? (icon as IconName) : 'pin';
};

export const MODE_ICONS = { WALK: 'walk', BICYCLE: 'bike', MOTORCYCLE: 'moto', CAR: 'car' } as const;

const template = document.createElement('template');

/** Élément SVG de l'icône, à la taille demandée ; il prend la couleur du texte (currentColor). */
export const iconElement = (name: IconName, size = 20): SVGElement => {
  template.innerHTML = ICONS[name];
  const svg = template.content.firstElementChild as SVGElement;
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  return svg;
};

@Component({
  selector: 'app-icon',
  template: '',
  styles: `:host { display: inline-flex; flex: none; line-height: 0; }`,
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(20);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    effect(() => host.replaceChildren(iconElement(this.name(), this.size())));
  }
}
