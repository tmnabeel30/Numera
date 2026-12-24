/** General size guide, shared by its own page and the product page. */
const ABAYA = [
  ['52', '132 cm', `5'0" to 5'2"`],
  ['54', '137 cm', `5'2" to 5'4"`],
  ['56', '142 cm', `5'4" to 5'6"`],
  ['58', '147 cm', `5'6" to 5'8"`],
  ['60', '152 cm', `5'8" to 5'10"`],
];

const SUIT = [
  ['S', '36 in', '34 in'],
  ['M', '38 in', '36 in'],
  ['L', '40 in', '38 in'],
  ['XL', '42 in', '40 in'],
  ['XXL', '44 in', '42 in'],
];

function Table({ caption, head, rows }: { caption: string; head: string[]; rows: string[][] }) {
  return (
    <div className="size-table-wrap">
      <table className="size-table">
        <caption>{caption}</caption>
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} scope="col">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r[0]}>
              <th scope="row">{r[0]}</th>
              {r.slice(1).map((c) => (
                <td key={c}>{c}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const AbayaSizes = () => (
  <Table caption="Abayas" head={['Size', 'Length', 'Usually fits height']} rows={ABAYA} />
);

export const SuitSizes = () => (
  <Table caption="Suits, ghararas, shararas and tops" head={['Size', 'Kameez chest', 'Usually fits bust up to']} rows={SUIT} />
);
