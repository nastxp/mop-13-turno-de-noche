import { readFileSync, writeFileSync } from 'node:fs';
import { Data, Resource, NtExecutable, NtExecutableResource } from 'resedit';
import { ico } from './steam-art.mjs';

// Solo se invoca tras verificar el SHA-256 del runtime. El resultado debe firmarse por separado.
export function brand(file, version) {
  const exe = NtExecutable.from(readFileSync(file), { ignoreCert: true });
  const res = NtExecutableResource.from(exe);
  const [group] = Resource.IconGroupEntry.fromEntries(res.entries);
  const [meta] = Resource.VersionInfo.fromEntries(res.entries);
  if (!group || !meta) throw Error('Faltan los recursos de Windows de Electron.');
  const icons = Data.IconFile.from(ico()).icons.map((i) => i.data);
  Resource.IconGroupEntry.replaceIconsForResource(res.entries, group.id, group.lang, icons);
  const [major, minor, revision] = version.split('.').map(Number);
  meta.setFileVersion(major, minor, revision, 0, 1033);
  meta.setProductVersion(major, minor, revision, 0, 1033);
  meta.setStringValues(
    { lang: 1033, codepage: 1200 },
    {
      CompanyName: '',
      FileDescription: 'MOP-13 · Turno de noche',
      ProductName: 'MOP-13',
      InternalName: 'MOP-13.exe',
      OriginalFilename: 'MOP-13.exe',
    },
  );
  meta.outputToResourceEntries(res.entries);
  res.outputResource(exe);
  writeFileSync(file, Buffer.from(exe.generate()));
}
