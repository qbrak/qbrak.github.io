import type * as THREE from 'three';
import type { Tug, TugSpec, TowWorld } from '../engine/index.ts';
import type { TowScene } from '../render/scene.ts';
import type { SnowLayer } from '../snow/layer.ts';
import type { PlaneSnow } from '../snow/planes.ts';

/** What the shift lends to the part the player is working in. */
export interface Host { world: TowWorld; scene: TowScene; /** Put your buttons in here. */ ui: HTMLElement; toast(text: string, seconds?: number, bad?: boolean): void; snow: SnowLayer | null; skins: PlaneSnow | null }
export interface Input { steer: number; drive: number; brake: boolean; strength?: number }
/** One kind of work. It can be left half way with `end` and taken up again with `begin`. */
export interface Part { begin(host: Host, aircraftId: string): void | Promise<void>; /** Once a frame, before the world moves. */ step(dt: number, input: Input): void; readonly done: boolean; end(): void; /** One line for the panel. */ readonly say?: string; /** After the scene's own update, to place people and take the camera. */ look?(dt: number): void; /** The machine touched something. */ touched?(): void; /** So near the airplane that first gear suits it. */ readonly close?: boolean; /** The player is on foot: no wheel and lever. */ readonly foot?: boolean }
export interface Look { root: THREE.Object3D; /** Once a frame while driven. */ update(dt: number, time: number): void }
export interface Machine { name: string; spec: TugSpec; /** Made once; stays in the scene all morning. */ look(tug: Tug): Look }
