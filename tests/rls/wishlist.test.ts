// «Per provar» (migració 6): la llista de restaurants on vol anar cada grup.
//
// - Només la veuen els membres del grup; el restaurant de la llista entra al
//   catàleg del grup (i de ningú més).
// - S'hi afegeix només per RPC (add_to_wishlist), amb la deduplicació de
//   create_visit: quan hi aneu, la sala apunta al mateix restaurant.
// - Cadascú treu la seva fila; un admin, qualsevol del grup.
// - Qui surt del grup o esborra el compte s'emporta les seves files.
// - Un restaurant sense visites ni llista surt del catàleg; si en té, es queda.
// (Que anon no hi té res: isolation.test.ts. Permisos exactes: schema-guard.)

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { getLocalStack } from '../helpers/local-stack'
import {
  adminClient,
  cleanup,
  createClosedVisit,
  createGroup,
  createTestUser,
  signIn,
  uniqueEmail,
  type Client,
} from '../helpers/factory'

let admin: Client
let asAna: Client // admin d'Amics i de Parella
let asAmic: Client
let asAmic2: Client
let asParella: Client
let ana: string
let amic: string
let amic2: string
let parella: string
let gAmics: string
let gParella: string
const stamp = Date.now()
const name = (label: string) => `Llista ${label} ${stamp}`

async function rows(groupId: string, restaurantId: string) {
  const { data } = await admin
    .from('wishlist')
    .select('user_id, note, created_at')
    .eq('group_id', groupId)
    .eq('restaurant_id', restaurantId)
    .order('created_at')
  return data ?? []
}

async function restaurantExists(id: string) {
  const { data } = await admin.from('restaurants').select('id').eq('id', id)
  return (data ?? []).length === 1
}

async function sees(client: Client, restaurantId: string) {
  const { data } = await client.from('restaurants').select('id').eq('id', restaurantId)
  return (data ?? []).length === 1
}

async function add(client: Client, groupId: string, args: { id?: string; label?: string; note?: string; city?: string }) {
  return client.rpc('add_to_wishlist', {
    p_group_id: groupId,
    p_restaurant_id: args.id,
    p_restaurant_name: args.label ? name(args.label) : undefined,
    p_city: args.city ?? 'Prova',
    p_cuisine_origin: args.id ? undefined : 'jp',
    p_note: args.note,
  })
}

async function addNew(client: Client, groupId: string, label: string, note?: string): Promise<string> {
  const { data, error } = await add(client, groupId, { label, note })
  if (error || !data) throw new Error(`add_to_wishlist(${label}): ${error?.message}`)
  return data
}

beforeAll(async () => {
  const stack = getLocalStack()
  admin = adminClient(stack)
  const emails = {
    ana: uniqueEmail('wish-ana'),
    amic: uniqueEmail('wish-amic'),
    amic2: uniqueEmail('wish-amic2'),
    parella: uniqueEmail('wish-parella'),
  }
  ana = await createTestUser(admin, emails.ana, 'Ana')
  amic = await createTestUser(admin, emails.amic, 'Amic')
  amic2 = await createTestUser(admin, emails.amic2, 'Amic Dos')
  parella = await createTestUser(admin, emails.parella, 'Parella')

  gAmics = await createGroup(admin, 'Amics llista (test)', [
    { userId: ana, role: 'admin' },
    { userId: amic, role: 'member' },
    { userId: amic2, role: 'member' },
  ])
  gParella = await createGroup(admin, 'Parella llista (test)', [
    { userId: ana, role: 'admin' },
    { userId: parella, role: 'member' },
  ])

  asAna = await signIn(stack, emails.ana)
  asAmic = await signIn(stack, emails.amic)
  asAmic2 = await signIn(stack, emails.amic2)
  asParella = await signIn(stack, emails.parella)
})

afterAll(async () => {
  await cleanup(admin, [gAmics, gParella], [ana, amic, amic2, parella], [])
})

describe('afegir a la llista', () => {
  it('un membre afegeix un restaurant nou: fila seva amb la nota, i el grup el veu al catàleg', async () => {
    const r = await addNew(asAmic, gAmics, 'nou', '  Diuen que el brou és boníssim  ')
    expect(await rows(gAmics, r)).toMatchObject([{ user_id: amic, note: 'Diuen que el brou és boníssim' }])
    expect(await sees(asAmic, r)).toBe(true)
    expect(await sees(asAmic2, r)).toBe(true)
    const { data } = await asAmic2.from('wishlist').select('user_id').eq('restaurant_id', r)
    expect(data).toEqual([{ user_id: amic }])
  })

  it('«jo també»: un altre membre hi suma la seva fila pel restaurant triat', async () => {
    const r = await addNew(asAmic, gAmics, 'jo també')
    const { error } = await add(asAmic2, gAmics, { id: r })
    expect(error).toBeNull()
    expect((await rows(gAmics, r)).map((w) => w.user_id)).toEqual([amic, amic2])
  })

  it('tornar-lo a afegir renova la fila; la nota es queda si no se n\'escriu cap de nova', async () => {
    const r = await addNew(asAmic, gAmics, 'renovar', 'Primera nota')
    const [before] = await rows(gAmics, r)
    await add(asAmic, gAmics, { id: r })
    const [kept] = await rows(gAmics, r)
    expect(kept.note).toBe('Primera nota')
    expect(Date.parse(kept.created_at)).toBeGreaterThan(Date.parse(before.created_at))
    await add(asAmic, gAmics, { id: r, note: 'Segona nota' })
    expect((await rows(gAmics, r)).map((w) => w.note)).toEqual(['Segona nota'])
  })

  it('escriure el mateix nom i població reaprofita el restaurant (deduplicació)', async () => {
    const r = await addNew(asAmic, gAmics, 'duplicat')
    const { data } = await asAmic2.rpc('add_to_wishlist', {
      p_group_id: gAmics,
      p_restaurant_name: `  ${name('DUPLICAT')} `,
      p_city: 'prova',
      p_cuisine_origin: 'it',
    })
    expect(data).toBe(r)
  })

  it('una nota de més de 140 caràcters no entra', async () => {
    const { error } = await add(asAmic, gAmics, { label: 'nota llarga', note: 'x'.repeat(141) })
    expect(error?.message).toBe('note_too_long')
  })

  it('no es pot escriure directament a la taula (només per RPC)', async () => {
    const r = await addNew(asAmic, gAmics, 'directe')
    const insert = await asAmic2.from('wishlist').insert({ group_id: gAmics, user_id: amic2, restaurant_id: r })
    expect(insert.error).not.toBeNull()
    const update = await asAmic.from('wishlist').update({ note: 'canviada' }).eq('restaurant_id', r)
    expect(update.error).not.toBeNull()
    expect(await rows(gAmics, r)).toMatchObject([{ user_id: amic, note: null }])
  })
})

describe('aïllament entre grups', () => {
  let rAmics: string
  let rParella: string

  beforeAll(async () => {
    rAmics = await addNew(asAmic, gAmics, 'només Amics', 'Nota d\'Amics')
    rParella = await addNew(asParella, gParella, 'només Parella', 'Nota de Parella')
  })

  it('Parella no veu la llista d\'Amics ni el seu restaurant (i a l\'inrevés)', async () => {
    const parellaSees = await asParella.from('wishlist').select('restaurant_id').eq('group_id', gAmics)
    expect(parellaSees.data ?? []).toHaveLength(0)
    expect(await sees(asParella, rAmics)).toBe(false)
    const amicSees = await asAmic.from('wishlist').select('restaurant_id').eq('group_id', gParella)
    expect(amicSees.data ?? []).toHaveLength(0)
    expect(await sees(asAmic, rParella)).toBe(false)
  })

  it('l\'Ana, que és als dos grups, veu les dues llistes (control positiu)', async () => {
    const { data } = await asAna.from('wishlist').select('group_id').in('restaurant_id', [rAmics, rParella])
    expect((data ?? []).map((w) => w.group_id).sort()).toEqual([gAmics, gParella].sort())
  })

  it('no s\'hi pot afegir res a un grup on no ets', async () => {
    const { error } = await add(asParella, gAmics, { label: 'intrús' })
    expect(error?.message).toBe('not_member')
    const { data } = await admin.from('restaurants').select('id').eq('name', name('intrús'))
    expect(data ?? []).toHaveLength(0)
  })

  it('no pots apuntar un restaurant que només coneix un altre grup pel seu id', async () => {
    const { error } = await add(asParella, gParella, { id: rAmics })
    expect(error?.message).toBe('restaurant_not_found')
    expect(await rows(gParella, rAmics)).toHaveLength(0)
  })

  it('si dos grups apunten el mateix restaurant, cadascú només veu les seves files', async () => {
    const { data: shared } = await asAmic.rpc('add_to_wishlist', {
      p_group_id: gAmics,
      p_restaurant_name: name('només Parella'),
      p_city: 'Prova',
      p_cuisine_origin: 'it',
    })
    expect(shared).toBe(rParella)
    const { data } = await asAmic.from('wishlist').select('group_id, note').eq('restaurant_id', rParella)
    expect(data).toEqual([{ group_id: gAmics, note: null }])
  })

  it('un altre grup no pot esborrar files de la teva llista', async () => {
    const { data } = await asParella.from('wishlist').delete().eq('restaurant_id', rAmics).select('user_id')
    expect(data ?? []).toHaveLength(0)
    expect(await rows(gAmics, rAmics)).toHaveLength(1)
  })
})

describe('treure de la llista', () => {
  it('un membre no pot treure la fila d\'un altre', async () => {
    const r = await addNew(asAmic, gAmics, 'aliena')
    const { data } = await asAmic2.from('wishlist').delete().eq('restaurant_id', r).select('user_id')
    expect(data ?? []).toHaveLength(0)
    expect(await rows(gAmics, r)).toHaveLength(1)
  })

  it('cadascú treu la seva; mentre en quedi una, el restaurant es queda', async () => {
    const r = await addNew(asAmic, gAmics, 'la meva')
    await add(asAmic2, gAmics, { id: r })
    const { data } = await asAmic2.from('wishlist').delete().eq('restaurant_id', r).eq('user_id', amic2).select('user_id')
    expect(data).toEqual([{ user_id: amic2 }])
    expect((await rows(gAmics, r)).map((w) => w.user_id)).toEqual([amic])
    expect(await restaurantExists(r)).toBe(true)
  })

  it('un admin les treu totes; sense visites, el restaurant surt del catàleg', async () => {
    const r = await addNew(asAmic, gAmics, 'admin')
    await add(asAmic2, gAmics, { id: r })
    const { data } = await asAna.from('wishlist').delete().eq('group_id', gAmics).eq('restaurant_id', r).select('user_id')
    expect(data ?? []).toHaveLength(2)
    expect(await restaurantExists(r)).toBe(false)
  })

  it('si el grup hi ha anat, el restaurant es queda encara que es tregui de la llista', async () => {
    const r = await addNew(asAmic, gAmics, 'visitat')
    await createClosedVisit(admin, { groupId: gAmics, restaurantId: r, hostId: amic, participants: [amic] })
    await asAmic.from('wishlist').delete().eq('restaurant_id', r)
    expect(await rows(gAmics, r)).toHaveLength(0)
    expect(await restaurantExists(r)).toBe(true)
  })

  it('esborrar l\'única visita no treu del catàleg un restaurant que és a la llista', async () => {
    const r = await addNew(asAmic, gAmics, 'visita esborrada')
    const { visitId } = await createClosedVisit(admin, { groupId: gAmics, restaurantId: r, hostId: amic, participants: [amic] })
    const { data } = await asAmic.from('visits').delete().eq('id', visitId).select('id')
    expect(data ?? []).toHaveLength(1)
    expect(await restaurantExists(r)).toBe(true)
    expect(await sees(asAmic, r)).toBe(true)
  })
})

describe('quan hi aneu', () => {
  it('la sala es pot obrir amb el restaurant de la llista (pel seu id o escrivint-lo igual)', async () => {
    const r = await addNew(asAmic, gAmics, 'hi anem')
    const byId = await asAmic2.rpc('create_visit', {
      p_group_id: gAmics,
      p_restaurant_id: r,
      p_restaurant_name: '',
      p_city: '',
      p_address: '',
      p_cuisine_origin: null as unknown as string,
      p_visit_date: '2026-12-30',
      p_price_per_person: null as unknown as number,
    })
    expect(byId.error).toBeNull()
    expect(byId.data?.restaurant_id).toBe(r)

    const byName = await asAmic2.rpc('create_visit', {
      p_group_id: gAmics,
      p_restaurant_id: null as unknown as string,
      p_restaurant_name: name('HI ANEM'),
      p_city: 'Prova',
      p_address: '',
      p_cuisine_origin: 'it',
      p_visit_date: '2026-12-30',
      p_price_per_person: null as unknown as number,
    })
    expect(byName.error).toBeNull()
    expect(byName.data?.restaurant_id).toBe(r)
    await admin.from('visits').delete().in('id', [byId.data!.id, byName.data!.id])
  })
})

describe('sortir del grup', () => {
  it('qui surt s\'emporta les seves files; el restaurant que només volia ell, també', async () => {
    const email = uniqueEmail('wish-leaver')
    const leaver = await createTestUser(admin, email, 'Se\'n va')
    await admin.from('group_members').insert({ group_id: gAmics, user_id: leaver, role: 'member' })
    const asLeaver = await signIn(getLocalStack(), email)

    const onlyMine = await addNew(asLeaver, gAmics, 'només meu', 'Me\'n vaig')
    const shared = await addNew(asLeaver, gAmics, 'compartit')
    await add(asAmic, gAmics, { id: shared })

    const { error } = await asLeaver.rpc('leave_group', { p_group_id: gAmics })
    expect(error).toBeNull()
    expect(await rows(gAmics, onlyMine)).toHaveLength(0)
    expect(await restaurantExists(onlyMine)).toBe(false)
    expect((await rows(gAmics, shared)).map((w) => w.user_id)).toEqual([amic])
    await cleanup(admin, [], [leaver], [])
  })

  it('esborrar el compte s\'emporta les files i les notes', async () => {
    const email = uniqueEmail('wish-deleted')
    const gone = await createTestUser(admin, email, 'Esborrat')
    await admin.from('group_members').insert({ group_id: gAmics, user_id: gone, role: 'member' })
    const asGone = await signIn(getLocalStack(), email)
    const r = await addNew(asGone, gAmics, 'compte esborrat', 'Text que identifica')
    await add(asAmic, gAmics, { id: r })

    const { error } = await asGone.rpc('delete_my_account')
    expect(error).toBeNull()
    const left = await rows(gAmics, r)
    expect(left.map((w) => w.user_id)).toEqual([amic])
    const { data } = await admin.from('wishlist').select('note').eq('user_id', gone)
    expect(data ?? []).toHaveLength(0)
    await cleanup(admin, [], [gone], [])
  })

  it('esborrar un grup amb llista i visites neteja el catàleg', async () => {
    const solo = await createGroup(admin, 'Grup que s\'esborra (test)', [{ userId: amic, role: 'admin' }])
    const wished = await addNew(asAmic, solo, 'grup esborrat')
    const visited = await addNew(asAmic, solo, 'grup esborrat visitat')
    await createClosedVisit(admin, { groupId: solo, restaurantId: visited, hostId: amic, participants: [amic] })

    const { error } = await admin.from('groups').delete().eq('id', solo)
    expect(error).toBeNull()
    expect(await restaurantExists(wished)).toBe(false)
    expect(await restaurantExists(visited)).toBe(false)
  })
})
