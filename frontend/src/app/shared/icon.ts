import { Component, ElementRef, effect, inject, input } from '@angular/core';
import {
  ArrowLeft, ArrowRight, ArrowUp, ArrowUpDown, Bell, Bike, Building2, CarFront, Check, ChevronRight, CircleAlert, CircleDot,
  CircleHelp, Clock, Compass, CornerUpLeft, CornerUpRight, Download, Expand, Flag, Heart, History, IconNode, Landmark,
  Layers, LayoutDashboard, LocateFixed, LogOut, Map, MapPin, MapPinPlus, Menu, Minus, Moon, Motorbike, Phone, Plus,
  RefreshCw, RotateCw, Route, Search, Send, Settings, Share2, Shield, ShieldAlert, Ship, Star, Sun, Trash2,
  TriangleAlert, Undo2, User, Users, Volume2, VolumeX, WifiOff, X, createElement, Box, Activity, ScrollText,
  SlidersHorizontal, ToggleRight, Camera, KeyRound, ArrowUpRight, Eye, EyeOff, Lock, Mail, ShieldCheck,
} from 'lucide';

/** Silhouette de marcheur de la maquette (tracé Tabler Icons, licence MIT), absente de Lucide. */
const WALKER: IconNode = [
  ['path', { d: 'M12 4a1 1 0 1 0 2 0a1 1 0 1 0 -2 0' }], ['path', { d: 'M7 21l3 -4' }],
  ['path', { d: 'M16 21l-2 -4l-3 -3l1 -6' }], ['path', { d: 'M6 12l2 -3l4 -1l3 3l3 1' }],
];

const ICONS = {
  'arrow-left': ArrowLeft, 'arrow-right': ArrowRight, 'arrow-up': ArrowUp, swap: ArrowUpDown, bell: Bell, bike: Bike,
  building: Building2, car: CarFront, check: Check, chevron: ChevronRight, alert: CircleAlert, origin: CircleDot,
  help: CircleHelp, clock: Clock, mail: Mail, compass: Compass, left: CornerUpLeft, right: CornerUpRight, download: Download,
  expand: Expand, flag: Flag, heart: Heart, history: History, landmark: Landmark, layers: Layers,
  dashboard: LayoutDashboard, locate: LocateFixed, logout: LogOut, map: Map, pin: MapPin, 'pin-plus': MapPinPlus,
  menu: Menu, minus: Minus, moon: Moon, moto: Motorbike, phone: Phone, plus: Plus, refresh: RefreshCw,
  roundabout: RotateCw, route: Route, search: Search, send: Send, settings: Settings, share: Share2, shield: Shield,
  'shield-alert': ShieldAlert, ferry: Ship, star: Star, sun: Sun, trash: Trash2, warning: TriangleAlert, uturn: Undo2,
  user: User, users: Users, volume: Volume2, mute: VolumeX, offline: WifiOff, close: X, cube: Box, walk: WALKER,
  activity: Activity, log: ScrollText, sliders: SlidersHorizontal, toggle: ToggleRight, camera: Camera, key: KeyRound,
  'arrow-up-right': ArrowUpRight, eye: Eye, 'eye-off': EyeOff, lock: Lock, 'shield-check': ShieldCheck,
} satisfies Record<string, IconNode>;

export type IconName = keyof typeof ICONS;

export const MODE_ICONS = { WALK: 'walk', BICYCLE: 'bike', MOTORCYCLE: 'moto', CAR: 'car' } as const;

export const iconElement = (name: IconName, size = 20): SVGElement =>
  createElement(ICONS[name], { width: size, height: size, 'stroke-width': 2, 'aria-hidden': 'true' });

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
