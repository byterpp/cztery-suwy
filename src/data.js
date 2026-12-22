export const STROKES = ['Ssanie', 'Sprężanie', 'Praca', 'Wydech'];

// view: camera direction, look-at point and frame size in engine units
export const SERVICES = [
  { id: 'zaplon', name: 'Świece i cewki', price: 180, parts: ['coils'], with: ['cover'], dot: [0.5, 6.7, 0], text: 'Szarpie przy ruszaniu albo świeci kontrolka silnika? Sprawdzamy każdy cylinder osobno. Zwykle na poczekaniu.', view: { az: -0.5, el: 0.12, target: [0, 5.85, 0], w: 4.9, h: 3 } },
  { id: 'glowica', name: 'Uszczelka pod głowicą', price: 1900, parts: ['head', 'gasket', 'cams'], dot: [1.6, 3.1, 1], text: 'Głowica jedzie do planowania, a my wymieniamy uszczelkę, śruby i uszczelniacze zaworów. Od trzech do pięciu dni.', view: { az: -0.42, el: 0.3, target: [0, 3.6, 0], w: 5.2, h: 3.4 } },
  { id: 'rozrzad', name: 'Rozrząd', price: 890, parts: ['timing'], dot: [-4.06, 3.25, 0.63], text: 'Pasek, napinacz, rolki i pompa wody w jednym komplecie. Zerwany pasek zwykle kończy się remontem, więc nie ma co czekać. Jeden dzień.', view: { az: -1.12, el: 0.1, target: [-4.2, 1.6, 0], w: 3.2, h: 5 } },
  { id: 'dolot', name: 'Dolot i wtrysk', price: 290, parts: ['intake'], dot: [0.5, 2.05, 3.6], text: 'Szukamy lewego powietrza dymem, czyścimy przepustnicę i sprawdzamy dawki wtryskiwaczy. Kilka godzin.', view: { az: -0.35, el: 0.28, target: [0.2, 2.4, 3.2], w: 5, h: 2.4 } },
  { id: 'wydech', name: 'Układ wydechowy', price: 350, parts: ['exhaust'], dot: [0.7, 1.6, -3.1], text: 'Spawamy, wymieniamy odcinki i regenerujemy filtr DPF. Bez wycinania czegokolwiek. Od kilku godzin do dwóch dni.', view: { az: -2.55, el: 0.16, target: [0.5, 0.75, -2.9], w: 5, h: 4.4 } },
  { id: 'remont', name: 'Remont silnika', price: 6500, parts: ['pistons'], dot: [-0.5, -1.4, 0], text: 'Tłoki, pierścienie, panewki i wał. Mierzymy wszystko przed złożeniem, a protokół dostajesz razem z autem. Do trzech tygodni.', view: { az: -0.55, el: 0.16, target: [-0.2, -2, 0], w: 5, h: 3.6 } },
  { id: 'sprzeglo', name: 'Sprzęgło i dwumasa', price: 1400, parts: ['clutch', 'flywheel'], dot: [4.15, -2.05, 0], text: 'Tarcza, docisk i łożysko wymieniane razem. Koło dwumasowe najpierw mierzymy, bo nie zawsze trzeba je kupować. Dwa dni.', view: { az: 0.85, el: 0.12, target: [3.7, -2.65, 0], w: 3, h: 2.6 } },
  { id: 'olej', name: 'Olej i filtry', price: 249, parts: ['pan', 'filter'], dot: [0, -4.1, 0.7], text: 'Olej zgodny z normą producenta, filtr oleju, powietrza i kabinowy. Stary olej oglądamy pod światło i mówimy, co w nim widać. Około godziny.', view: { az: -0.3, el: 0.42, target: [0.1, -4, 0.7], w: 5.4, h: 3.2 } },
];

export const FAULTS = [
  { id: 'belt', book: 'diagnoza', name: 'Pisk przy ruszaniu', cause: 'Pasek osprzętu ślizga się na kole', text: 'Najczęściej to zużyty pasek albo słaby napinacz. Pisk nasila się rano i w deszczu. Jeśli pasek pęknie, stracisz ładowanie, a czasem też wspomaganie.', level: 2, advice: 'Umów się w tym tygodniu', price: 190 },
  { id: 'tappet', book: 'olej', name: 'Stukanie na zimnym silniku', cause: 'Popychacze nie dostają oleju', text: 'Najpierw sprawdź bagnet, bo tak brzmi zbyt niski poziom oleju. Jeśli poziom jest dobry, a stukanie nie znika po kilku minutach, zajrzymy pod pokrywę zaworów.', level: 2, advice: 'Sprawdź olej jeszcze dziś', price: 249 },
  { id: 'bearing', book: 'diagnoza', name: 'Buczenie, które rośnie z prędkością', cause: 'Zużyte łożysko koła', text: 'Skręć łagodnie w lewo i w prawo. Jeżeli buczenie zmienia się w zakręcie, to prawie na pewno łożysko po bardziej obciążonej stronie.', level: 2, advice: 'Umów się w tym tygodniu', price: 380 },
  { id: 'brake', book: 'diagnoza', name: 'Zgrzyt przy hamowaniu', cause: 'Klocki starte do metalu', text: 'Okładziny już nie ma i metal trze o tarczę. Droga hamowania jest dłuższa, a każdy kilometr niszczy tarcze.', level: 3, advice: 'Nie jedź dalej, zadzwoń', price: 420 },
  { id: 'exhaust', book: 'wydech', name: 'Pyrkanie spod podłogi', cause: 'Nieszczelny wydech', text: 'Spaliny uciekają przed tłumikiem, zwykle na łączeniu albo spawie. Jeśli czujesz je w kabinie, jedź z otwartym oknem prosto do warsztatu.', level: 2, advice: 'Umów się w tym tygodniu', price: 350 },
];
