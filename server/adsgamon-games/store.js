import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DATA_DIR = path.join(__dirname, "data");
const STORE_FILE = path.join(DATA_DIR, "games-db.json");

let persistTimer = null;

export const TOP_10_LEAGUES = [
  {
    code: "UCL",
    name: "UEFA Champions League",
    short: "UCL",
    country: "Europe",
    sport: "FOOTBALL",
    teams: [
      {
        id: "ucl_rma",
        name: "Real Madrid",
        short: "RMA",
        venue: "Santiago Bernabéu",
        coach: "Carlo Ancelotti",
        formation: "4-3-3 Counter-Press",
        kit: { primary: "#F8FAFC", secondary: "#FACC15", accent: "#1E293B" },
        attack: 94, midfield: 91, defense: 88, pace: 95, stamina: 90, clutch: 96, form: 93,
        stars: ["Kylian Mbappé (93)", "Vinícius Jr (92)", "Jude Bellingham (91)"],
        lineup: [
          { num: 1, name: "Thibaut Courtois", pos: "GK", rating: 90 },
          { num: 2, name: "Dani Carvajal", pos: "RB", rating: 86 },
          { num: 22, name: "Antonio Rüdiger", pos: "CB", rating: 88 },
          { num: 8, name: "Federico Valverde", pos: "CM", rating: 89 },
          { num: 5, name: "Jude Bellingham", pos: "CAM", rating: 91 },
          { num: 7, name: "Vinícius Júnior", pos: "LW", rating: 92 },
          { num: 9, name: "Kylian Mbappé", pos: "ST", rating: 93 },
        ],
      },
      {
        id: "ucl_mci",
        name: "Manchester City",
        short: "MCI",
        venue: "Etihad Stadium",
        coach: "Pep Guardiola",
        formation: "3-2-4-1 Possession",
        kit: { primary: "#38BDF8", secondary: "#FFFFFF", accent: "#0C4A6E" },
        attack: 93, midfield: 94, defense: 89, pace: 88, stamina: 92, clutch: 91, form: 90,
        stars: ["Erling Haaland (93)", "Phil Foden (90)", "Rodri (92)"],
        lineup: [
          { num: 31, name: "Ederson", pos: "GK", rating: 88 },
          { num: 3, name: "Rúben Dias", pos: "CB", rating: 89 },
          { num: 24, name: "Josko Gvardiol", pos: "LB", rating: 86 },
          { num: 16, name: "Rodri", pos: "CDM", rating: 92 },
          { num: 17, name: "Kevin De Bruyne", pos: "CAM", rating: 90 },
          { num: 47, name: "Phil Foden", pos: "RW", rating: 90 },
          { num: 9, name: "Erling Haaland", pos: "ST", rating: 93 },
        ],
      },
      {
        id: "ucl_bay",
        name: "Bayern Munich",
        short: "BAY",
        venue: "Allianz Arena",
        coach: "Vincent Kompany",
        formation: "4-2-3-1 Direct Attack",
        kit: { primary: "#E11D48", secondary: "#F8FAFC", accent: "#881337" },
        attack: 92, midfield: 89, defense: 86, pace: 90, stamina: 91, clutch: 90, form: 89,
        stars: ["Harry Kane (92)", "Jamal Musiala (90)", "Joshua Kimmich (89)"],
        lineup: [
          { num: 1, name: "Manuel Neuer", pos: "GK", rating: 87 },
          { num: 19, name: "Alphonso Davies", pos: "LB", rating: 86 },
          { num: 2, name: "Dayot Upamecano", pos: "CB", rating: 85 },
          { num: 6, name: "Joshua Kimmich", pos: "CDM", rating: 89 },
          { num: 42, name: "Jamal Musiala", pos: "CAM", rating: 90 },
          { num: 17, name: "Michael Olise", pos: "RW", rating: 86 },
          { num: 9, name: "Harry Kane", pos: "ST", rating: 92 },
        ],
      },
      {
        id: "ucl_int",
        name: "Inter Milan",
        short: "INT",
        venue: "San Siro",
        coach: "Simone Inzaghi",
        formation: "3-5-2 Wingback Overload",
        kit: { primary: "#2563EB", secondary: "#0F172A", accent: "#FACC15" },
        attack: 89, midfield: 90, defense: 90, pace: 86, stamina: 91, clutch: 89, form: 90,
        stars: ["Lautaro Martínez (90)", "Nicolò Barella (89)", "Alessandro Bastoni (88)"],
        lineup: [
          { num: 1, name: "Yann Sommer", pos: "GK", rating: 87 },
          { num: 95, name: "Alessandro Bastoni", pos: "CB", rating: 88 },
          { num: 32, name: "Federico Dimarco", pos: "LWB", rating: 86 },
          { num: 23, name: "Nicolò Barella", pos: "CM", rating: 89 },
          { num: 20, name: "Hakan Çalhanoğlu", pos: "CDM", rating: 88 },
          { num: 9, name: "Marcus Thuram", pos: "ST", rating: 86 },
          { num: 10, name: "Lautaro Martínez", pos: "ST", rating: 90 },
        ],
      },
      {
        id: "ucl_liv",
        name: "Liverpool",
        short: "LIV",
        venue: "Anfield",
        coach: "Arne Slot",
        formation: "4-2-3-1 Vertical Transition",
        kit: { primary: "#DC2626", secondary: "#FEF08A", accent: "#7F1D1D" },
        attack: 91, midfield: 89, defense: 89, pace: 92, stamina: 94, clutch: 92, form: 93,
        stars: ["Mohamed Salah (91)", "Virgil van Dijk (90)", "Alexis Mac Allister (88)"],
        lineup: [
          { num: 1, name: "Alisson Becker", pos: "GK", rating: 90 },
          { num: 66, name: "Trent Alexander-Arnold", pos: "RB", rating: 88 },
          { num: 4, name: "Virgil van Dijk", pos: "CB", rating: 90 },
          { num: 10, name: "Alexis Mac Allister", pos: "CM", rating: 88 },
          { num: 8, name: "Dominik Szoboszlai", pos: "CAM", rating: 86 },
          { num: 7, name: "Luis Díaz", pos: "LW", rating: 87 },
          { num: 11, name: "Mohamed Salah", pos: "RW", rating: 91 },
        ],
      },
      {
        id: "ucl_bar",
        name: "FC Barcelona",
        short: "BAR",
        venue: "Spotify Camp Nou",
        coach: "Hansi Flick",
        formation: "4-2-3-1 High Line",
        kit: { primary: "#1D4ED8", secondary: "#DC2626", accent: "#FACC15" },
        attack: 92, midfield: 90, defense: 85, pace: 91, stamina: 90, clutch: 89, form: 92,
        stars: ["Lamine Yamal (90)", "Raphinha (89)", "Pedri (89)"],
        lineup: [
          { num: 1, name: "Marc-André ter Stegen", pos: "GK", rating: 89 },
          { num: 23, name: "Jules Koundé", pos: "RB", rating: 87 },
          { num: 2, name: "Pau Cubarsí", pos: "CB", rating: 84 },
          { num: 8, name: "Pedri", pos: "CM", rating: 89 },
          { num: 11, name: "Raphinha", pos: "LW", rating: 89 },
          { num: 19, name: "Lamine Yamal", pos: "RW", rating: 90 },
          { num: 9, name: "Robert Lewandowski", pos: "ST", rating: 89 },
        ],
      },
    ],
  },
  {
    code: "EPL",
    name: "English Premier League",
    short: "Premier League",
    country: "England",
    sport: "FOOTBALL",
    teams: [
      {
        id: "epl_ars",
        name: "Arsenal",
        short: "ARS",
        venue: "Emirates Stadium",
        coach: "Mikel Arteta",
        formation: "4-3-3 High Block",
        kit: { primary: "#EF4444", secondary: "#FFFFFF", accent: "#991B1B" },
        attack: 90, midfield: 91, defense: 92, pace: 90, stamina: 93, clutch: 89, form: 92,
        stars: ["Bukayo Saka (90)", "Martin Ødegaard (90)", "William Saliba (89)"],
        lineup: [
          { num: 22, name: "David Raya", pos: "GK", rating: 87 },
          { num: 2, name: "William Saliba", pos: "CB", rating: 89 },
          { num: 6, name: "Gabriel Magalhães", pos: "CB", rating: 88 },
          { num: 41, name: "Declan Rice", pos: "CDM", rating: 89 },
          { num: 8, name: "Martin Ødegaard", pos: "CAM", rating: 90 },
          { num: 7, name: "Bukayo Saka", pos: "RW", rating: 90 },
          { num: 29, name: "Kai Havertz", pos: "CF", rating: 85 },
        ],
      },
      {
        id: "epl_che",
        name: "Chelsea",
        short: "CHE",
        venue: "Stamford Bridge",
        coach: "Enzo Maresca",
        formation: "4-2-3-1 Inverted FB",
        kit: { primary: "#1D4ED8", secondary: "#F8FAFC", accent: "#93C5FD" },
        attack: 89, midfield: 88, defense: 85, pace: 91, stamina: 90, clutch: 89, form: 89,
        stars: ["Cole Palmer (90)", "Moisés Caicedo (87)", "Enzo Fernández (86)"],
        lineup: [
          { num: 1, name: "Robert Sánchez", pos: "GK", rating: 82 },
          { num: 24, name: "Reece James", pos: "RB", rating: 86 },
          { num: 6, name: "Levi Colwill", pos: "CB", rating: 84 },
          { num: 25, name: "Moisés Caicedo", pos: "CDM", rating: 87 },
          { num: 8, name: "Enzo Fernández", pos: "CM", rating: 86 },
          { num: 20, name: "Cole Palmer", pos: "CAM", rating: 90 },
          { num: 15, name: "Nicolas Jackson", pos: "ST", rating: 84 },
        ],
      },
      {
        id: "epl_mun",
        name: "Manchester United",
        short: "MUN",
        venue: "Old Trafford",
        coach: "Ruben Amorim",
        formation: "3-4-2-1 Transition",
        kit: { primary: "#B91C1C", secondary: "#FFFFFF", accent: "#111827" },
        attack: 87, midfield: 86, defense: 84, pace: 89, stamina: 88, clutch: 87, form: 85,
        stars: ["Bruno Fernandes (88)", "Kobbie Mainoo (83)", "Amad Diallo (83)"],
        lineup: [
          { num: 24, name: "André Onana", pos: "GK", rating: 85 },
          { num: 6, name: "Lisandro Martínez", pos: "CB", rating: 85 },
          { num: 4, name: "Matthijs de Ligt", pos: "CB", rating: 85 },
          { num: 37, name: "Kobbie Mainoo", pos: "CM", rating: 83 },
          { num: 8, name: "Bruno Fernandes", pos: "CAM", rating: 88 },
          { num: 16, name: "Amad Diallo", pos: "RW", rating: 83 },
          { num: 9, name: "Rasmus Højlund", pos: "ST", rating: 83 },
        ],
      },
      {
        id: "epl_tot",
        name: "Tottenham Hotspur",
        short: "TOT",
        venue: "Tottenham Hotspur Stadium",
        coach: "Ange Postecoglou",
        formation: "4-3-3 High Press",
        kit: { primary: "#F8FAFC", secondary: "#1E293B", accent: "#38BDF8" },
        attack: 88, midfield: 86, defense: 83, pace: 91, stamina: 91, clutch: 86, form: 86,
        stars: ["Son Heung-min (88)", "James Maddison (86)", "Cristian Romero (86)"],
        lineup: [
          { num: 1, name: "Guglielmo Vicario", pos: "GK", rating: 85 },
          { num: 23, name: "Pedro Porro", pos: "RB", rating: 84 },
          { num: 17, name: "Cristian Romero", pos: "CB", rating: 86 },
          { num: 30, name: "Rodrigo Bentancur", pos: "CM", rating: 84 },
          { num: 10, name: "James Maddison", pos: "CAM", rating: 86 },
          { num: 21, name: "Dejan Kulusevski", pos: "RW", rating: 85 },
          { num: 7, name: "Son Heung-min", pos: "LW", rating: 88 },
        ],
      },
      {
        id: "epl_new",
        name: "Newcastle United",
        short: "NEW",
        venue: "St James' Park",
        coach: "Eddie Howe",
        formation: "4-3-3 Intense Press",
        kit: { primary: "#111827", secondary: "#F8FAFC", accent: "#FACC15" },
        attack: 87, midfield: 87, defense: 85, pace: 90, stamina: 92, clutch: 86, form: 87,
        stars: ["Alexander Isak (88)", "Bruno Guimarães (87)", "Anthony Gordon (85)"],
        lineup: [
          { num: 22, name: "Nick Pope", pos: "GK", rating: 84 },
          { num: 2, name: "Kieran Trippier", pos: "RB", rating: 83 },
          { num: 4, name: "Sven Botman", pos: "CB", rating: 84 },
          { num: 39, name: "Bruno Guimarães", pos: "CM", rating: 87 },
          { num: 8, name: "Sandro Tonali", pos: "CM", rating: 85 },
          { num: 10, name: "Anthony Gordon", pos: "LW", rating: 85 },
          { num: 14, name: "Alexander Isak", pos: "ST", rating: 88 },
        ],
      },
      {
        id: "epl_avl",
        name: "Aston Villa",
        short: "AVL",
        venue: "Villa Park",
        coach: "Unai Emery",
        formation: "4-2-3-1 Structured Block",
        kit: { primary: "#7F1D1D", secondary: "#38BDF8", accent: "#FFFFFF" },
        attack: 87, midfield: 86, defense: 85, pace: 88, stamina: 90, clutch: 87, form: 88,
        stars: ["Ollie Watkins (87)", "Morgan Rogers (83)", "Emiliano Martínez (88)"],
        lineup: [
          { num: 23, name: "Emiliano Martínez", pos: "GK", rating: 88 },
          { num: 4, name: "Ezri Konsa", pos: "CB", rating: 84 },
          { num: 14, name: "Pau Torres", pos: "CB", rating: 84 },
          { num: 8, name: "Youri Tielemans", pos: "CM", rating: 84 },
          { num: 27, name: "Morgan Rogers", pos: "CAM", rating: 83 },
          { num: 7, name: "John McGinn", pos: "RM", rating: 83 },
          { num: 11, name: "Ollie Watkins", pos: "ST", rating: 87 },
        ],
      },
    ],
  },
  {
    code: "LALIGA",
    name: "Spain La Liga EA Sports",
    short: "La Liga",
    country: "Spain",
    sport: "FOOTBALL",
    teams: [
      {
        id: "lal_atm",
        name: "Atlético Madrid",
        short: "ATM",
        venue: "Cívitas Metropolitano",
        coach: "Diego Simeone",
        formation: "3-5-2 Low Block Counter",
        kit: { primary: "#DC2626", secondary: "#FFFFFF", accent: "#1E3A8A" },
        attack: 89, midfield: 88, defense: 89, pace: 87, stamina: 92, clutch: 90, form: 89,
        stars: ["Julián Álvarez (88)", "Antoine Griezmann (88)", "Jan Oblak (89)"],
        lineup: [
          { num: 13, name: "Jan Oblak", pos: "GK", rating: 89 },
          { num: 2, name: "José Giménez", pos: "CB", rating: 85 },
          { num: 24, name: "Robin Le Normand", pos: "CB", rating: 84 },
          { num: 5, name: "Rodrigo De Paul", pos: "CM", rating: 85 },
          { num: 8, name: "Pablo Barrios", pos: "CM", rating: 82 },
          { num: 7, name: "Antoine Griezmann", pos: "CF", rating: 88 },
          { num: 19, name: "Julián Álvarez", pos: "ST", rating: 88 },
        ],
      },
      {
        id: "lal_ath",
        name: "Athletic Club Bilbao",
        short: "ATH",
        venue: "San Mamés",
        coach: "Ernesto Valverde",
        formation: "4-2-3-1 Basque Press",
        kit: { primary: "#EF4444", secondary: "#F8FAFC", accent: "#0F172A" },
        attack: 86, midfield: 85, defense: 85, pace: 92, stamina: 91, clutch: 86, form: 88,
        stars: ["Nico Williams (87)", "Oihan Sancet (84)", "Iñaki Williams (84)"],
        lineup: [
          { num: 1, name: "Unai Simón", pos: "GK", rating: 86 },
          { num: 3, name: "Daniel Vivian", pos: "CB", rating: 84 },
          { num: 17, name: "Yuri Berchiche", pos: "LB", rating: 81 },
          { num: 16, name: "Ruiz de Galarreta", pos: "CM", rating: 82 },
          { num: 8, name: "Oihan Sancet", pos: "CAM", rating: 84 },
          { num: 9, name: "Iñaki Williams", pos: "RW", rating: 84 },
          { num: 10, name: "Nico Williams", pos: "LW", rating: 87 },
        ],
      },
      {
        id: "lal_vil",
        name: "Villarreal CF",
        short: "VIL",
        venue: "Estadio de la Cerámica",
        coach: "Marcelino",
        formation: "4-4-2 Fluid Transition",
        kit: { primary: "#FACC15", secondary: "#1E3A8A", accent: "#0F172A" },
        attack: 85, midfield: 84, defense: 82, pace: 87, stamina: 88, clutch: 84, form: 86,
        stars: ["Álex Baena (85)", "Ayoze Pérez (83)", "Gerard Moreno (84)"],
        lineup: [
          { num: 13, name: "Diego Conde", pos: "GK", rating: 80 },
          { num: 8, name: "Juan Foyth", pos: "RB", rating: 82 },
          { num: 10, name: "Dani Parejo", pos: "CM", rating: 83 },
          { num: 16, name: "Álex Baena", pos: "LM", rating: 85 },
          { num: 22, name: "Ayoze Pérez", pos: "ST", rating: 83 },
          { num: 7, name: "Gerard Moreno", pos: "ST", rating: 84 },
          { num: 15, name: "Thierno Barry", pos: "ST", rating: 81 },
        ],
      },
      {
        id: "lal_rso",
        name: "Real Sociedad",
        short: "RSO",
        venue: "Reale Arena",
        coach: "Imanol Alguacil",
        formation: "4-3-3 Ball Control",
        kit: { primary: "#0284C7", secondary: "#FFFFFF", accent: "#0F172A" },
        attack: 84, midfield: 86, defense: 84, pace: 86, stamina: 89, clutch: 84, form: 85,
        stars: ["Martín Zubimendi (86)", "Takefusa Kubo (85)", "Mikel Oyarzabal (84)"],
        lineup: [
          { num: 1, name: "Álex Remiro", pos: "GK", rating: 84 },
          { num: 5, name: "Igor Zubeldia", pos: "CB", rating: 82 },
          { num: 4, name: "Martín Zubimendi", pos: "CDM", rating: 86 },
          { num: 23, name: "Brais Méndez", pos: "CM", rating: 83 },
          { num: 14, name: "Takefusa Kubo", pos: "RW", rating: 85 },
          { num: 10, name: "Mikel Oyarzabal", pos: "ST", rating: 84 },
          { num: 9, name: "Orri Óskarsson", pos: "ST", rating: 79 },
        ],
      },
    ],
  },
  {
    code: "SERIE_A",
    name: "Italy Serie A Enilive",
    short: "Serie A",
    country: "Italy",
    sport: "FOOTBALL",
    teams: [
      {
        id: "sa_mil",
        name: "AC Milan",
        short: "ACM",
        venue: "San Siro",
        coach: "Sérgio Conceição",
        formation: "4-2-3-1 Left Wing Surge",
        kit: { primary: "#DC2626", secondary: "#0F172A", accent: "#FFFFFF" },
        attack: 88, midfield: 86, defense: 85, pace: 92, stamina: 89, clutch: 87, form: 87,
        stars: ["Rafael Leão (88)", "Christian Pulisic (86)", "Theo Hernández (87)"],
        lineup: [
          { num: 16, name: "Mike Maignan", pos: "GK", rating: 88 },
          { num: 19, name: "Theo Hernández", pos: "LB", rating: 87 },
          { num: 23, name: "Fikayo Tomori", pos: "CB", rating: 84 },
          { num: 14, name: "Tijjani Reijnders", pos: "CM", rating: 86 },
          { num: 11, name: "Christian Pulisic", pos: "RW", rating: 86 },
          { num: 10, name: "Rafael Leão", pos: "LW", rating: 88 },
          { num: 7, name: "Álvaro Morata", pos: "ST", rating: 83 },
        ],
      },
      {
        id: "sa_juv",
        name: "Juventus",
        short: "JUV",
        venue: "Allianz Stadium",
        coach: "Thiago Motta",
        formation: "4-2-3-1 Tactical Wall",
        kit: { primary: "#F8FAFC", secondary: "#0F172A", accent: "#FACC15" },
        attack: 86, midfield: 86, defense: 88, pace: 86, stamina: 90, clutch: 87, form: 86,
        stars: ["Dušan Vlahović (86)", "Kenan Yıldız (83)", "Gleison Bremer (87)"],
        lineup: [
          { num: 29, name: "Michele Di Gregorio", pos: "GK", rating: 83 },
          { num: 3, name: "Gleison Bremer", pos: "CB", rating: 87 },
          { num: 27, name: "Andrea Cambiaso", pos: "LB", rating: 84 },
          { num: 5, name: "Manuel Locatelli", pos: "CDM", rating: 84 },
          { num: 8, name: "Teun Koopmeiners", pos: "CAM", rating: 85 },
          { num: 10, name: "Kenan Yıldız", pos: "LW", rating: 83 },
          { num: 9, name: "Dušan Vlahović", pos: "ST", rating: 86 },
        ],
      },
      {
        id: "sa_nap",
        name: "SSC Napoli",
        short: "NAP",
        venue: "Stadio Diego Armando Maradona",
        coach: "Antonio Conte",
        formation: "4-3-3 Intense Discipline",
        kit: { primary: "#0EA5E9", secondary: "#FFFFFF", accent: "#0C4A6E" },
        attack: 87, midfield: 87, defense: 86, pace: 89, stamina: 91, clutch: 88, form: 90,
        stars: ["Khvicha Kvaratskhelia (87)", "Romelu Lukaku (84)", "Scott McTominay (84)"],
        lineup: [
          { num: 1, name: "Alex Meret", pos: "GK", rating: 83 },
          { num: 22, name: "Giovanni Di Lorenzo", pos: "RB", rating: 84 },
          { num: 4, name: "Alessandro Buongiorno", pos: "CB", rating: 85 },
          { num: 68, name: "Stanislav Lobotka", pos: "CDM", rating: 85 },
          { num: 8, name: "Scott McTominay", pos: "CM", rating: 84 },
          { num: 77, name: "Khvicha Kvaratskhelia", pos: "LW", rating: 87 },
          { num: 11, name: "Romelu Lukaku", pos: "ST", rating: 84 },
        ],
      },
      {
        id: "sa_ata",
        name: "Atalanta BC",
        short: "ATA",
        venue: "Gewiss Stadium",
        coach: "Gian Piero Gasperini",
        formation: "3-4-1-2 Man-Marking Press",
        kit: { primary: "#1D4ED8", secondary: "#090D16", accent: "#FFFFFF" },
        attack: 89, midfield: 86, defense: 85, pace: 89, stamina: 92, clutch: 88, form: 91,
        stars: ["Ademola Lookman (87)", "Mateo Retegui (85)", "Éderson (85)"],
        lineup: [
          { num: 29, name: "Marco Carnesecchi", pos: "GK", rating: 84 },
          { num: 4, name: "Isak Hien", pos: "CB", rating: 82 },
          { num: 13, name: "Éderson", pos: "CM", rating: 85 },
          { num: 15, name: "Marten de Roon", pos: "CDM", rating: 83 },
          { num: 17, name: "Charles De Ketelaere", pos: "CAM", rating: 84 },
          { num: 11, name: "Ademola Lookman", pos: "LW", rating: 87 },
          { num: 32, name: "Mateo Retegui", pos: "ST", rating: 85 },
        ],
      },
    ],
  },
  {
    code: "BUNDESLIGA",
    name: "Germany Bundesliga",
    short: "Bundesliga",
    country: "Germany",
    sport: "FOOTBALL",
    teams: [
      {
        id: "bun_lev",
        name: "Bayer Leverkusen",
        short: "LEV",
        venue: "BayArena",
        coach: "Xabi Alonso",
        formation: "3-4-2-1 Tempo Control",
        kit: { primary: "#DC2626", secondary: "#090D16", accent: "#FACC15" },
        attack: 89, midfield: 90, defense: 87, pace: 91, stamina: 93, clutch: 95, form: 91,
        stars: ["Florian Wirtz (90)", "Granit Xhaka (87)", "Victor Boniface (86)"],
        lineup: [
          { num: 1, name: "Lukáš Hrádecký", pos: "GK", rating: 85 },
          { num: 4, name: "Jonathan Tah", pos: "CB", rating: 87 },
          { num: 30, name: "Jeremie Frimpong", pos: "RWB", rating: 87 },
          { num: 20, name: "Álex Grimaldo", pos: "LWB", rating: 87 },
          { num: 34, name: "Granit Xhaka", pos: "CDM", rating: 87 },
          { num: 10, name: "Florian Wirtz", pos: "CAM", rating: 90 },
          { num: 22, name: "Victor Boniface", pos: "ST", rating: 86 },
        ],
      },
      {
        id: "bun_bvb",
        name: "Borussia Dortmund",
        short: "BVB",
        venue: "Signal Iduna Park",
        coach: "Nuri Şahin",
        formation: "4-2-3-1 Yellow Wall Tempo",
        kit: { primary: "#FACC15", secondary: "#0F172A", accent: "#FFFFFF" },
        attack: 87, midfield: 85, defense: 84, pace: 91, stamina: 89, clutch: 87, form: 86,
        stars: ["Serhou Guirassy (86)", "Julian Brandt (85)", "Karim Adeyemi (83)"],
        lineup: [
          { num: 1, name: "Gregor Kobel", pos: "GK", rating: 88 },
          { num: 4, name: "Nico Schlotterbeck", pos: "CB", rating: 86 },
          { num: 26, name: "Julian Ryerson", pos: "RB", rating: 82 },
          { num: 20, name: "Marcel Sabitzer", pos: "CM", rating: 84 },
          { num: 10, name: "Julian Brandt", pos: "CAM", rating: 85 },
          { num: 27, name: "Karim Adeyemi", pos: "LW", rating: 83 },
          { num: 9, name: "Serhou Guirassy", pos: "ST", rating: 86 },
        ],
      },
      {
        id: "bun_rbl",
        name: "RB Leipzig",
        short: "RBL",
        venue: "Red Bull Arena",
        coach: "Marco Rose",
        formation: "4-4-2 Gegenpress",
        kit: { primary: "#F8FAFC", secondary: "#E11D48", accent: "#1E3A8A" },
        attack: 87, midfield: 85, defense: 85, pace: 90, stamina: 90, clutch: 85, form: 86,
        stars: ["Xavi Simons (86)", "Loïs Openda (86)", "Benjamin Šeško (84)"],
        lineup: [
          { num: 1, name: "Péter Gulácsi", pos: "GK", rating: 84 },
          { num: 4, name: "Willi Orbán", pos: "CB", rating: 84 },
          { num: 22, name: "David Raum", pos: "LB", rating: 83 },
          { num: 14, name: "Christoph Baumgartner", pos: "CAM", rating: 82 },
          { num: 10, name: "Xavi Simons", pos: "LW", rating: 86 },
          { num: 11, name: "Loïs Openda", pos: "ST", rating: 86 },
          { num: 30, name: "Benjamin Šeško", pos: "ST", rating: 84 },
        ],
      },
      {
        id: "bun_stu",
        name: "VfB Stuttgart",
        short: "STU",
        venue: "MHPArena",
        coach: "Sebastian Hoeneß",
        formation: "4-2-3-1 Vertical Fluid",
        kit: { primary: "#FFFFFF", secondary: "#DC2626", accent: "#0F172A" },
        attack: 85, midfield: 84, defense: 83, pace: 87, stamina: 89, clutch: 85, form: 86,
        stars: ["Deniz Undav (84)", "Angelo Stiller (84)", "Enzo Millot (83)"],
        lineup: [
          { num: 33, name: "Alexander Nübel", pos: "GK", rating: 84 },
          { num: 7, name: "Maximilian Mittelstädt", pos: "LB", rating: 82 },
          { num: 6, name: "Angelo Stiller", pos: "CDM", rating: 84 },
          { num: 8, name: "Enzo Millot", pos: "CAM", rating: 83 },
          { num: 18, name: "Jamie Leweling", pos: "RW", rating: 81 },
          { num: 26, name: "Deniz Undav", pos: "ST", rating: 84 },
          { num: 9, name: "Ermedin Demirović", pos: "ST", rating: 83 },
        ],
      },
    ],
  },
  {
    code: "LIGUE_1",
    name: "France Ligue 1 McDonald's",
    short: "Ligue 1",
    country: "France",
    sport: "FOOTBALL",
    teams: [
      {
        id: "l1_psg",
        name: "Paris Saint-Germain",
        short: "PSG",
        venue: "Parc des Princes",
        coach: "Luis Enrique",
        formation: "4-3-3 Fluid Wingers",
        kit: { primary: "#1E3A8A", secondary: "#EF4444", accent: "#F8FAFC" },
        attack: 91, midfield: 89, defense: 87, pace: 94, stamina: 91, clutch: 89, form: 92,
        stars: ["Ousmane Dembélé (90)", "Vitinha (88)", "Achraf Hakimi (88)"],
        lineup: [
          { num: 99, name: "Gianluigi Donnarumma", pos: "GK", rating: 89 },
          { num: 2, name: "Achraf Hakimi", pos: "RB", rating: 88 },
          { num: 5, name: "Marquinhos", pos: "CB", rating: 88 },
          { num: 17, name: "Vitinha", pos: "CM", rating: 88 },
          { num: 87, name: "João Neves", pos: "CM", rating: 86 },
          { num: 29, name: "Bradley Barcola", pos: "LW", rating: 86 },
          { num: 10, name: "Ousmane Dembélé", pos: "RW", rating: 90 },
        ],
      },
      {
        id: "l1_mon",
        name: "AS Monaco",
        short: "ASM",
        venue: "Stade Louis-II",
        coach: "Adi Hütter",
        formation: "4-2-3-1 Quick Transition",
        kit: { primary: "#EF4444", secondary: "#FFFFFF", accent: "#FACC15" },
        attack: 86, midfield: 85, defense: 84, pace: 89, stamina: 89, clutch: 85, form: 87,
        stars: ["Aleksandr Golovin (84)", "Maghnes Akliouche (83)", "Denis Zakaria (84)"],
        lineup: [
          { num: 1, name: "Radosław Majecki", pos: "GK", rating: 81 },
          { num: 2, name: "Vanderson", pos: "RB", rating: 83 },
          { num: 6, name: "Denis Zakaria", pos: "CDM", rating: 84 },
          { num: 10, name: "Aleksandr Golovin", pos: "CAM", rating: 84 },
          { num: 11, name: "Maghnes Akliouche", pos: "RW", rating: 83 },
          { num: 7, name: "Eliesse Ben Seghir", pos: "LW", rating: 82 },
          { num: 36, name: "Breel Embolo", pos: "ST", rating: 82 },
        ],
      },
      {
        id: "l1_om",
        name: "Olympique de Marseille",
        short: "OM",
        venue: "Orange Vélodrome",
        coach: "Roberto De Zerbi",
        formation: "4-2-3-1 De Zerbi Bait",
        kit: { primary: "#FFFFFF", secondary: "#38BDF8", accent: "#0F172A" },
        attack: 86, midfield: 85, defense: 83, pace: 88, stamina: 89, clutch: 86, form: 88,
        stars: ["Mason Greenwood (85)", "Adrien Rabiot (85)", "Pierre-Emile Højbjerg (84)"],
        lineup: [
          { num: 1, name: "Gerónimo Rulli", pos: "GK", rating: 83 },
          { num: 5, name: "Leonardo Balerdi", pos: "CB", rating: 83 },
          { num: 23, name: "Pierre-Emile Højbjerg", pos: "CDM", rating: 84 },
          { num: 25, name: "Adrien Rabiot", pos: "CM", rating: 85 },
          { num: 10, name: "Mason Greenwood", pos: "RW", rating: 85 },
          { num: 44, name: "Luis Henrique", pos: "LW", rating: 82 },
          { num: 9, name: "Elye Wahi", pos: "ST", rating: 82 },
        ],
      },
      {
        id: "l1_lil",
        name: "LOSC Lille",
        short: "LIL",
        venue: "Stade Pierre-Mauroy",
        coach: "Bruno Génésio",
        formation: "4-2-3-1 Compact Counter",
        kit: { primary: "#DC2626", secondary: "#1E3A8A", accent: "#FFFFFF" },
        attack: 85, midfield: 84, defense: 84, pace: 87, stamina: 89, clutch: 86, form: 87,
        stars: ["Jonathan David (86)", "Edon Zhegrova (84)", "Lucas Chevalier (85)"],
        lineup: [
          { num: 30, name: "Lucas Chevalier", pos: "GK", rating: 85 },
          { num: 18, name: "Bafodé Diakité", pos: "CB", rating: 82 },
          { num: 21, name: "Benjamin André", pos: "CDM", rating: 83 },
          { num: 8, name: "Angel Gomes", pos: "CAM", rating: 83 },
          { num: 23, name: "Edon Zhegrova", pos: "RW", rating: 84 },
          { num: 7, name: "Matias Fernandez", pos: "LW", rating: 80 },
          { num: 9, name: "Jonathan David", pos: "ST", rating: 86 },
        ],
      },
    ],
  },
  {
    code: "NPFL",
    name: "Nigeria Premier Football League",
    short: "NPFL",
    country: "Nigeria",
    sport: "FOOTBALL",
    teams: [
      {
        id: "npfl_eny",
        name: "Enyimba FC",
        short: "ENY",
        venue: "Enyimba International Stadium",
        coach: "Yemi Olanrewaju",
        formation: "4-3-3 Aba Attack",
        kit: { primary: "#0284C7", secondary: "#FFFFFF", accent: "#FACC15" },
        attack: 83, midfield: 82, defense: 81, pace: 88, stamina: 90, clutch: 86, form: 86,
        stars: ["Ezekiel Edidiong (82)", "Joseph Atule (83)", "Somtochukwu Okafor (80)"],
        lineup: [
          { num: 1, name: "Ani Ozoemena", pos: "GK", rating: 80 },
          { num: 2, name: "Chigozie Chilekwu", pos: "RB", rating: 79 },
          { num: 5, name: "Paschal Eze", pos: "CB", rating: 80 },
          { num: 8, name: "Daniel Daga", pos: "CM", rating: 82 },
          { num: 10, name: "Ezekiel Edidiong", pos: "CAM", rating: 82 },
          { num: 7, name: "Joseph Atule", pos: "LW", rating: 83 },
          { num: 9, name: "Ifeanyi Ihemekwele", pos: "ST", rating: 82 },
        ],
      },
      {
        id: "npfl_rem",
        name: "Remo Stars FC",
        short: "REM",
        venue: "Remo Stars Stadium Ikenne",
        coach: "Daniel Ogunmodede",
        formation: "4-2-3-1 Sky Blue Tempo",
        kit: { primary: "#38BDF8", secondary: "#0F172A", accent: "#FACC15" },
        attack: 84, midfield: 83, defense: 82, pace: 89, stamina: 91, clutch: 85, form: 89,
        stars: ["Sikiru Alimi (84)", "Jide Fatokun (81)", "Sadiq Ismail (82)"],
        lineup: [
          { num: 16, name: "Kayode Bankole", pos: "GK", rating: 81 },
          { num: 13, name: "Sadiq Ismail", pos: "RB", rating: 82 },
          { num: 4, name: "Nduka Junior", pos: "CB", rating: 81 },
          { num: 6, name: "Jide Fatokun", pos: "CM", rating: 81 },
          { num: 10, name: "Tochukwu Michael", pos: "CAM", rating: 81 },
          { num: 11, name: "Franck Mawuena", pos: "RW", rating: 82 },
          { num: 9, name: "Sikiru Alimi", pos: "ST", rating: 84 },
        ],
      },
      {
        id: "npfl_riv",
        name: "Rivers United",
        short: "RIV",
        venue: "Adokiye Amiesimaka Stadium",
        coach: "Finidi George",
        formation: "4-3-3 Port Harcourt Press",
        kit: { primary: "#1E3A8A", secondary: "#38BDF8", accent: "#FFFFFF" },
        attack: 83, midfield: 82, defense: 83, pace: 87, stamina: 90, clutch: 85, form: 87,
        stars: ["Aniekeme Okon (82)", "Kabiru Abdullahi (81)", "Sunday Faleye (82)"],
        lineup: [
          { num: 1, name: "Abiodun Akande", pos: "GK", rating: 80 },
          { num: 5, name: "Temple Emekayi", pos: "CB", rating: 81 },
          { num: 14, name: "Kazie Enyinnaya", pos: "RB", rating: 80 },
          { num: 8, name: "Aniekeme Okon", pos: "CM", rating: 82 },
          { num: 10, name: "Ubong Friday", pos: "LW", rating: 81 },
          { num: 7, name: "Sunday Faleye", pos: "RW", rating: 82 },
          { num: 9, name: "Kabiru Abdullahi", pos: "ST", rating: 81 },
        ],
      },
      {
        id: "npfl_ran",
        name: "Rangers International",
        short: "RAN",
        venue: "Nnamdi Azikiwe Stadium Enugu",
        coach: "Fidelis Ilechukwu",
        formation: "4-3-3 Flying Antelopes",
        kit: { primary: "#DC2626", secondary: "#FFFFFF", accent: "#0F172A" },
        attack: 83, midfield: 82, defense: 81, pace: 88, stamina: 90, clutch: 86, form: 87,
        stars: ["Godwin Obaje (83)", "Kazeem Ogunleye (82)", "Isaac Saviour (82)"],
        lineup: [
          { num: 1, name: "Japhet Opubo", pos: "GK", rating: 80 },
          { num: 3, name: "Kenneth Igboke", pos: "LB", rating: 81 },
          { num: 4, name: "Ifeanyi Onyebuchi", pos: "CB", rating: 81 },
          { num: 8, name: "Kazeem Ogunleye", pos: "CM", rating: 82 },
          { num: 10, name: "Isaac Saviour", pos: "CAM", rating: 82 },
          { num: 7, name: "Collins Ugwueze", pos: "RW", rating: 80 },
          { num: 9, name: "Godwin Obaje", pos: "ST", rating: 83 },
        ],
      },
    ],
  },
  {
    code: "NBA",
    name: "NBA Pro Basketball",
    short: "NBA",
    country: "USA",
    sport: "BASKETBALL",
    teams: [
      {
        id: "nba_bos",
        name: "Boston Celtics",
        short: "BOS",
        venue: "TD Garden",
        coach: "Joe Mazzulla",
        formation: "5-Out 3PT Spacing",
        kit: { primary: "#16A34A", secondary: "#F8FAFC", accent: "#14532D" },
        attack: 94, midfield: 91, defense: 92, pace: 88, stamina: 91, clutch: 92, form: 93,
        stars: ["Jayson Tatum (94)", "Jaylen Brown (90)", "Derrick White (87)"],
        lineup: [
          { num: 9, name: "Derrick White", pos: "PG", rating: 87 },
          { num: 4, name: "Jrue Holiday", pos: "SG", rating: 87 },
          { num: 7, name: "Jaylen Brown", pos: "SF", rating: 90 },
          { num: 0, name: "Jayson Tatum", pos: "PF", rating: 94 },
          { num: 8, name: "Kristaps Porziņģis", pos: "C", rating: 88 },
        ],
      },
      {
        id: "nba_okc",
        name: "Oklahoma City Thunder",
        short: "OKC",
        venue: "Paycom Center",
        coach: "Mark Daigneault",
        formation: "Five-Out Drive & Kick",
        kit: { primary: "#0EA5E9", secondary: "#F97316", accent: "#F8FAFC" },
        attack: 92, midfield: 91, defense: 94, pace: 94, stamina: 95, clutch: 92, form: 95,
        stars: ["Shai Gilgeous-Alexander (95)", "Jalen Williams (88)", "Chet Holmgren (88)"],
        lineup: [
          { num: 2, name: "Shai Gilgeous-Alexander", pos: "PG", rating: 95 },
          { num: 9, name: "Alex Caruso", pos: "SG", rating: 84 },
          { num: 8, name: "Jalen Williams", pos: "SF", rating: 88 },
          { num: 5, name: "Luguentz Dort", pos: "PF", rating: 83 },
          { num: 7, name: "Chet Holmgren", pos: "C", rating: 88 },
        ],
      },
      {
        id: "nba_den",
        name: "Denver Nuggets",
        short: "DEN",
        venue: "Ball Arena",
        coach: "Michael Malone",
        formation: "Jokic Hub Motion",
        kit: { primary: "#1E3A8A", secondary: "#FACC15", accent: "#B91C1C" },
        attack: 94, midfield: 92, defense: 87, pace: 85, stamina: 89, clutch: 95, form: 90,
        stars: ["Nikola Jokić (97)", "Jamal Murray (88)", "Aaron Gordon (85)"],
        lineup: [
          { num: 27, name: "Jamal Murray", pos: "PG", rating: 88 },
          { num: 0, name: "Christian Braun", pos: "SG", rating: 81 },
          { num: 1, name: "Michael Porter Jr.", pos: "SF", rating: 84 },
          { num: 32, name: "Aaron Gordon", pos: "PF", rating: 85 },
          { num: 15, name: "Nikola Jokić", pos: "C", rating: 97 },
        ],
      },
      {
        id: "nba_lal",
        name: "Los Angeles Lakers",
        short: "LAL",
        venue: "Crypto.com Arena",
        coach: "JJ Redick",
        formation: "Two-Man Pick & Roll",
        kit: { primary: "#7E22CE", secondary: "#FACC15", accent: "#F8FAFC" },
        attack: 91, midfield: 88, defense: 88, pace: 89, stamina: 87, clutch: 94, form: 89,
        stars: ["LeBron James (93)", "Anthony Davis (93)", "Austin Reaves (84)"],
        lineup: [
          { num: 15, name: "Austin Reaves", pos: "PG", rating: 84 },
          { num: 12, name: "Max Christie", pos: "SG", rating: 79 },
          { num: 28, name: "Rui Hachimura", pos: "PF", rating: 82 },
          { num: 23, name: "LeBron James", pos: "SF", rating: 93 },
          { num: 3, name: "Anthony Davis", pos: "C", rating: 93 },
        ],
      },
      {
        id: "nba_dal",
        name: "Dallas Mavericks",
        short: "DAL",
        venue: "American Airlines Center",
        coach: "Jason Kidd",
        formation: "Heliocentric Iso + Lob",
        kit: { primary: "#0284C7", secondary: "#0F172A", accent: "#E2E8F0" },
        attack: 93, midfield: 90, defense: 86, pace: 89, stamina: 89, clutch: 94, form: 90,
        stars: ["Luka Dončić (96)", "Kyrie Irving (91)", "Dereck Lively II (84)"],
        lineup: [
          { num: 77, name: "Luka Dončić", pos: "PG", rating: 96 },
          { num: 11, name: "Kyrie Irving", pos: "SG", rating: 91 },
          { num: 31, name: "Klay Thompson", pos: "SF", rating: 83 },
          { num: 25, name: "P.J. Washington", pos: "PF", rating: 83 },
          { num: 2, name: "Dereck Lively II", pos: "C", rating: 84 },
        ],
      },
      {
        id: "nba_gsw",
        name: "Golden State Warriors",
        short: "GSW",
        venue: "Chase Center",
        coach: "Steve Kerr",
        formation: "Split-Action Motion",
        kit: { primary: "#2563EB", secondary: "#FACC15", accent: "#F8FAFC" },
        attack: 92, midfield: 91, defense: 87, pace: 93, stamina: 88, clutch: 93, form: 89,
        stars: ["Stephen Curry (95)", "Draymond Green (85)", "Jonathan Kuminga (84)"],
        lineup: [
          { num: 30, name: "Stephen Curry", pos: "PG", rating: 95 },
          { num: 7, name: "Buddy Hield", pos: "SG", rating: 82 },
          { num: 22, name: "Andrew Wiggins", pos: "SF", rating: 83 },
          { num: 0, name: "Jonathan Kuminga", pos: "PF", rating: 84 },
          { num: 23, name: "Draymond Green", pos: "C", rating: 85 },
        ],
      },
      {
        id: "nba_mil",
        name: "Milwaukee Bucks",
        short: "MIL",
        venue: "Fiserv Forum",
        coach: "Doc Rivers",
        formation: "Paint Pressure + Kickout",
        kit: { primary: "#15803D", secondary: "#FDE68A", accent: "#1E293B" },
        attack: 92, midfield: 87, defense: 88, pace: 90, stamina: 89, clutch: 92, form: 88,
        stars: ["Giannis Antetokounmpo (96)", "Damian Lillard (90)", "Brook Lopez (82)"],
        lineup: [
          { num: 0, name: "Damian Lillard", pos: "PG", rating: 90 },
          { num: 5, name: "Gary Trent Jr.", pos: "SG", rating: 80 },
          { num: 22, name: "Khris Middleton", pos: "SF", rating: 84 },
          { num: 34, name: "Giannis Antetokounmpo", pos: "PF", rating: 96 },
          { num: 11, name: "Brook Lopez", pos: "C", rating: 82 },
        ],
      },
      {
        id: "nba_nyk",
        name: "New York Knicks",
        short: "NYK",
        venue: "Madison Square Garden",
        coach: "Tom Thibodeau",
        formation: "Brunson-KAT 2-Man Game",
        kit: { primary: "#1D4ED8", secondary: "#F97316", accent: "#FFFFFF" },
        attack: 91, midfield: 89, defense: 88, pace: 86, stamina: 92, clutch: 93, form: 90,
        stars: ["Jalen Brunson (93)", "Karl-Anthony Towns (91)", "Mikal Bridges (86)"],
        lineup: [
          { num: 11, name: "Jalen Brunson", pos: "PG", rating: 93 },
          { num: 25, name: "Mikal Bridges", pos: "SG", rating: 86 },
          { num: 8, name: "OG Anunoby", pos: "SF", rating: 86 },
          { num: 3, name: "Josh Hart", pos: "PF", rating: 83 },
          { num: 32, name: "Karl-Anthony Towns", pos: "C", rating: 91 },
        ],
      },
    ],
  },
  {
    code: "ATP_WTA",
    name: "ATP & WTA Grand Slam",
    short: "Grand Slam",
    country: "Global Tour",
    sport: "TENNIS",
    teams: [
      {
        id: "tn_sin",
        name: "Jannik Sinner",
        short: "SIN",
        venue: "Center Court (Hard)",
        coach: "Darren Cahill",
        formation: "All-Court Heavy Baseline",
        kit: { primary: "#F97316", secondary: "#0F172A", accent: "#FFFFFF" },
        attack: 95, midfield: 94, defense: 93, pace: 92, stamina: 94, clutch: 95, form: 96,
        stars: ["Serve 93", "Forehand 95", "Return 94"],
        lineup: [
          { num: 1, name: "1st Serve Avg: 204 km/h", pos: "SRV", rating: 93 },
          { num: 2, name: "Cross-Court Forehand", pos: "FH", rating: 95 },
          { num: 3, name: "Deep Return Efficiency", pos: "RET", rating: 94 },
        ],
      },
      {
        id: "tn_alc",
        name: "Carlos Alcaraz",
        short: "ALC",
        venue: "Court Philippe-Chatrier",
        coach: "Juan Carlos Ferrero",
        formation: "Explosive Drop-Shot Hybrid",
        kit: { primary: "#16A34A", secondary: "#FACC15", accent: "#FFFFFF" },
        attack: 95, midfield: 93, defense: 92, pace: 97, stamina: 95, clutch: 96, form: 94,
        stars: ["Drop Shot 96", "Forehand 94", "Speed 96"],
        lineup: [
          { num: 1, name: "Topspin Forehand Winner", pos: "FH", rating: 95 },
          { num: 2, name: "Disguised Drop Shot", pos: "NET", rating: 96 },
          { num: 3, name: "Court Coverage Speed", pos: "SPD", rating: 97 },
        ],
      },
      {
        id: "tn_djo",
        name: "Novak Djokovic",
        short: "DJO",
        venue: "Centre Court Wimbledon",
        coach: "Andy Murray",
        formation: "Lockdown Counter-Puncher",
        kit: { primary: "#2563EB", secondary: "#FFFFFF", accent: "#EF4444" },
        attack: 92, midfield: 96, defense: 96, pace: 89, stamina: 92, clutch: 98, form: 92,
        stars: ["Return 97", "Backhand 95", "Clutch 98"],
        lineup: [
          { num: 1, name: "Two-Handed Backhand", pos: "BH", rating: 95 },
          { num: 2, name: "Apex Return Percentage", pos: "RET", rating: 97 },
          { num: 3, name: "Tiebreak Win Rate", pos: "CLT", rating: 98 },
        ],
      },
      {
        id: "tn_zve",
        name: "Alexander Zverev",
        short: "ZVE",
        venue: "Rod Laver Arena",
        coach: "Alexander Zverev Sr.",
        formation: "Big-Serve Baseline Wall",
        kit: { primary: "#0F172A", secondary: "#FACC15", accent: "#FFFFFF" },
        attack: 91, midfield: 89, defense: 90, pace: 88, stamina: 92, clutch: 88, form: 90,
        stars: ["First Serve 95", "Backhand 92", "Reach 91"],
        lineup: [
          { num: 1, name: "1st Serve Avg: 214 km/h", pos: "SRV", rating: 95 },
          { num: 2, name: "Down-the-Line Backhand", pos: "BH", rating: 92 },
          { num: 3, name: "Rally Stamina Index", pos: "STA", rating: 92 },
        ],
      },
      {
        id: "tn_swi",
        name: "Iga Świątek",
        short: "SWI",
        venue: "Roland Garros Clay",
        coach: "Wim Fissette",
        formation: "Heavy Spin Aggressor",
        kit: { primary: "#E11D48", secondary: "#FFFFFF", accent: "#FACC15" },
        attack: 94, midfield: 93, defense: 92, pace: 94, stamina: 94, clutch: 93, form: 93,
        stars: ["Topspin FH 95", "Footwork 94", "Return 93"],
        lineup: [
          { num: 1, name: "High-RPM Topspin FH", pos: "FH", rating: 95 },
          { num: 2, name: "Clay Sliding Defense", pos: "DEF", rating: 94 },
          { num: 3, name: "Break Point Conversion", pos: "RET", rating: 93 },
        ],
      },
      {
        id: "tn_sab",
        name: "Aryna Sabalenka",
        short: "SAB",
        venue: "Arthur Ashe Hard",
        coach: "Anton Dubrov",
        formation: "First-Strike Power Hitter",
        kit: { primary: "#7C3AED", secondary: "#F472B6", accent: "#FFFFFF" },
        attack: 96, midfield: 90, defense: 89, pace: 92, stamina: 91, clutch: 93, form: 94,
        stars: ["Power Serve 94", "Winners 96", "Aggression 95"],
        lineup: [
          { num: 1, name: "Heavy Flat Forehand", pos: "FH", rating: 96 },
          { num: 2, name: "Kick/Slice First Serve", pos: "SRV", rating: 94 },
          { num: 3, name: "Return Aggression", pos: "RET", rating: 91 },
        ],
      },
      {
        id: "tn_gau",
        name: "Coco Gauff",
        short: "GAU",
        venue: "Indian Wells Hard",
        coach: "Matt Daly",
        formation: "Elite Athletic Counter",
        kit: { primary: "#10B981", secondary: "#FACC15", accent: "#0F172A" },
        attack: 90, midfield: 91, defense: 94, pace: 96, stamina: 95, clutch: 92, form: 92,
        stars: ["Foot Speed 96", "Backhand 93", "Defense 94"],
        lineup: [
          { num: 1, name: "Elite Track Speed", pos: "SPD", rating: 96 },
          { num: 2, name: "Signature Two-Handed BH", pos: "BH", rating: 93 },
          { num: 3, name: "Net Anticipation", pos: "NET", rating: 90 },
        ],
      },
      {
        id: "tn_fri",
        name: "Taylor Fritz",
        short: "FRI",
        venue: "US Open Flushing",
        coach: "Michael Russell",
        formation: "Ace Bomb + Forehand Putaway",
        kit: { primary: "#0284C7", secondary: "#FFFFFF", accent: "#EF4444" },
        attack: 91, midfield: 88, defense: 87, pace: 87, stamina: 90, clutch: 90, form: 91,
        stars: ["First Serve 94", "Inside-Out FH 92", "Hard Court 91"],
        lineup: [
          { num: 1, name: "Flat Cannon Serve", pos: "SRV", rating: 94 },
          { num: 2, name: "Inside-Out Forehand", pos: "FH", rating: 92 },
          { num: 3, name: "Baseline Depth", pos: "BSL", rating: 89 },
        ],
      },
    ],
  },
  {
    code: "F1",
    name: "Formula 1 World Championship",
    short: "Formula 1",
    country: "FIA Global",
    sport: "MOTORSPORT",
    teams: [
      {
        id: "f1_ver",
        name: "Max Verstappen (Red Bull)",
        short: "VER",
        venue: "Silverstone GP Circuit",
        coach: "Christian Horner",
        formation: "Low-Drag DRS Aero",
        kit: { primary: "#1E3A8A", secondary: "#EF4444", accent: "#FACC15" },
        attack: 96, midfield: 95, defense: 94, pace: 97, stamina: 95, clutch: 97, form: 95,
        stars: ["Pace 97", "Wet Grip 96", "Racecraft 95"],
        lineup: [
          { num: 1, name: "RB21 Honda PU Telemetry", pos: "ENG", rating: 95 },
          { num: 1, name: "Sector 2 High-Speed Aero", pos: "AERO", rating: 96 },
          { num: 1, name: "Tyre Degradation Mgmt", pos: "TYRE", rating: 95 },
        ],
      },
      {
        id: "f1_lec",
        name: "Charles Leclerc (Ferrari)",
        short: "LEC",
        venue: "Monza Temple of Speed",
        coach: "Frédéric Vasseur",
        formation: "Quali Peak & Late Braking",
        kit: { primary: "#DC2626", secondary: "#0F172A", accent: "#FACC15" },
        attack: 94, midfield: 93, defense: 90, pace: 96, stamina: 92, clutch: 93, form: 92,
        stars: ["Qualifying 96", "Braking 93", "DRS Pace 94"],
        lineup: [
          { num: 16, name: "SF-25 Scuderia V6", pos: "ENG", rating: 94 },
          { num: 16, name: "One-Lap Apex Attack", pos: "QUAL", rating: 96 },
          { num: 16, name: "Traction Exit Speed", pos: "TRAC", rating: 93 },
        ],
      },
      {
        id: "f1_nor",
        name: "Lando Norris (McLaren)",
        short: "NOR",
        venue: "Suzuka International",
        coach: "Andrea Stella",
        formation: "High-Downforce Sweepers",
        kit: { primary: "#F97316", secondary: "#0F172A", accent: "#38BDF8" },
        attack: 94, midfield: 94, defense: 91, pace: 95, stamina: 93, clutch: 91, form: 94,
        stars: ["Cornering 95", "Tire Mgmt 94", "Overtake 92"],
        lineup: [
          { num: 4, name: "MCL39 Mercedes PU", pos: "ENG", rating: 95 },
          { num: 4, name: "Medium-Speed Sweepers", pos: "AERO", rating: 95 },
          { num: 4, name: "Long-Stint Soft Pace", pos: "TYRE", rating: 94 },
        ],
      },
      {
        id: "f1_ham",
        name: "Lewis Hamilton (Ferrari)",
        short: "HAM",
        venue: "Interlagos São Paulo",
        coach: "Frédéric Vasseur",
        formation: "Undercut & Wet Mastery",
        kit: { primary: "#EF4444", secondary: "#FACC15", accent: "#0F172A" },
        attack: 93, midfield: 93, defense: 92, pace: 93, stamina: 94, clutch: 96, form: 92,
        stars: ["Race Craft 96", "Late Braking 95", "Consistency 94"],
        lineup: [
          { num: 44, name: "SF-25 Scuderia V6", pos: "ENG", rating: 94 },
          { num: 44, name: "Wet Weather Telemetry", pos: "WET", rating: 96 },
          { num: 44, name: "Braking Zone Precision", pos: "BRK", rating: 95 },
        ],
      },
      {
        id: "f1_pia",
        name: "Oscar Piastri (McLaren)",
        short: "PIA",
        venue: "Spa-Francorchamps",
        coach: "Andrea Stella",
        formation: "Smooth Exit & Defense",
        kit: { primary: "#FB923C", secondary: "#1E293B", accent: "#FFFFFF" },
        attack: 92, midfield: 92, defense: 91, pace: 93, stamina: 93, clutch: 94, form: 93,
        stars: ["Composure 94", "Sector Pace 92", "Start 92"],
        lineup: [
          { num: 81, name: "MCL39 Mercedes PU", pos: "ENG", rating: 94 },
          { num: 81, name: "Lap 1 Launch Reaction", pos: "STRT", rating: 92 },
          { num: 81, name: "Wheel-to-Wheel Defense", pos: "DEF", rating: 93 },
        ],
      },
      {
        id: "f1_rus",
        name: "George Russell (Mercedes)",
        short: "RUS",
        venue: "Marina Bay Street",
        coach: "Toto Wolff",
        formation: "Street Circuit Spec",
        kit: { primary: "#0F172A", secondary: "#2DD4BF", accent: "#FFFFFF" },
        attack: 91, midfield: 91, defense: 90, pace: 92, stamina: 92, clutch: 91, form: 91,
        stars: ["One-Lap Pace 93", "Defense 91", "Strategy 91"],
        lineup: [
          { num: 63, name: "W16 AMG Hybrid", pos: "ENG", rating: 92 },
          { num: 63, name: "Kerb Riding Balance", pos: "SUSP", rating: 91 },
          { num: 63, name: "1-Stop Tyre Nursing", pos: "TYRE", rating: 92 },
        ],
      },
    ],
  },
];

export const REAL_SPORTS_ROSTERS = {
  FOOTBALL: {
    league: "Top 7 Pro Football Leagues (UCL · EPL · LaLiga · Serie A · Bundesliga · Ligue 1 · NPFL)",
    teams: TOP_10_LEAGUES.filter((l) => l.sport === "FOOTBALL").flatMap((l) => l.teams),
  },
  BASKETBALL: {
    league: "NBA Pro Basketball",
    teams: TOP_10_LEAGUES.find((l) => l.code === "NBA")?.teams || [],
  },
  TENNIS: {
    league: "ATP & WTA Grand Slam Tour",
    teams: TOP_10_LEAGUES.find((l) => l.code === "ATP_WTA")?.teams || [],
  },
  MOTORSPORT: {
    league: "Formula 1 World Championship",
    teams: TOP_10_LEAGUES.find((l) => l.code === "F1")?.teams || [],
  },
};

const defaultGameConfigs = {
  CRASH: {
    key: "CRASH",
    name: "Aviator X Crash",
    enabled: true,
    houseEdgePct: 4.0,
    minStake: 50,
    maxStake: 250000,
    maxPayout: 5000000,
    maxMultiplier: 100.0,
    adscoinPer1000: 15,
    badge: "AI TELEMETRY",
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
  },
  MINES: {
    key: "MINES",
    name: "Diamond Mines Vault",
    enabled: true,
    houseEdgePct: 3.5,
    minStake: 50,
    maxStake: 200000,
    maxPayout: 3500000,
    maxMultiplier: 50.0,
    adscoinPer1000: 15,
    badge: "5x5 GRID",
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
  },
  PLINKO: {
    key: "PLINKO",
    name: "Plinko Turbo Drop",
    enabled: true,
    houseEdgePct: 3.8,
    minStake: 50,
    maxStake: 150000,
    maxPayout: 2500000,
    maxMultiplier: 28.0,
    adscoinPer1000: 12,
    badge: "UP TO 28x",
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
  },
  HILO: {
    key: "HILO",
    name: "AI Hi-Lo Card Oracle",
    enabled: true,
    houseEdgePct: 3.5,
    minStake: 50,
    maxStake: 150000,
    maxPayout: 2000000,
    maxMultiplier: 35.0,
    adscoinPer1000: 12,
    badge: "STREAK",
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
  },
  DICE: {
    key: "DICE",
    name: "Precision Dice Slider",
    enabled: true,
    houseEdgePct: 3.0,
    minStake: 50,
    maxStake: 300000,
    maxPayout: 3000000,
    maxMultiplier: 19.0,
    adscoinPer1000: 10,
    badge: "CUSTOM WIN %",
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
  },
  WHEEL: {
    key: "WHEEL",
    name: "AdS Gold #0 Wheel",
    enabled: true,
    houseEdgePct: 4.0,
    minStake: 50,
    maxStake: 200000,
    maxPayout: 2000000,
    maxMultiplier: 8.0,
    adscoinPer1000: 12,
    badge: "8.0x JACKPOT",
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
  },
  PENALTY: {
    key: "PENALTY",
    name: "Penalty Shootout Pro",
    enabled: true,
    houseEdgePct: 4.0,
    minStake: 50,
    maxStake: 200000,
    maxPayout: 1500000,
    maxMultiplier: 1.24,
    adscoinPer1000: 10,
    badge: "80% HIT",
    playDurationSec: 240,
    waitDurationSec: 300,
    roomMode: "TIMED_3_5M",
    timingSchemaV2: true,
  },
};

const defaultGameDecisions = {
  CRASH: {
    mode: "FAIR_RNG",
    forcedCrashPoint: null,
    oneShotOnly: true,
    updatedAt: null,
  },
  MINES: {
    mode: "FAIR_RNG",
    forceSafeTiles: 0,
    forceBombOnNextClick: false,
    oneShotOnly: true,
    updatedAt: null,
  },
  PLINKO: {
    mode: "FAIR_RNG",
    forcedSlot: null,
    customBuckets: {
      LOW: [5.5, 2.2, 1.4, 1.1, 0.9, 1.1, 1.4, 2.2, 5.5],
      MEDIUM: [12.0, 3.8, 1.8, 1.0, 0.5, 1.0, 1.8, 3.8, 12.0],
      HIGH: [28.0, 6.2, 2.1, 0.4, 0.2, 0.4, 2.1, 6.2, 28.0],
    },
    oneShotOnly: true,
    updatedAt: null,
  },
  HILO: {
    mode: "FAIR_RNG",
    forcedNextCard: null,
    oneShotOnly: true,
    updatedAt: null,
  },
  DICE: {
    mode: "FAIR_RNG",
    forcedRoll: null,
    oneShotOnly: true,
    updatedAt: null,
  },
  WHEEL: {
    mode: "FAIR_RNG",
    forcedLandedColor: null,
    goldMultiplier: 8.0,
    colorMultiplier: 1.92,
    oneShotOnly: true,
    updatedAt: null,
  },
  PENALTY: {
    mode: "FAIR_RNG",
    forcedKeeperDive: null,
    forcedResult: "AUTO",
    goalMultiplier: 1.24,
    topCornerMultiplier: 1.45,
    panenkaMultiplier: 1.65,
    keeperSkillPct: 22,
    seriesLadder: [1.24, 1.58, 2.08, 2.85, 4.10],
    strikerName: "K. Mbappé #9",
    strikerClub: "AdS Royal FC",
    keeperName: "E. Martínez #1",
    keeperClub: "Iron Wall XI",
    oneShotOnly: true,
    updatedAt: null,
  },
};

function createInitialInstantRoomStates() {
  const now = Date.now();
  const out = {};
  for (const key of Object.keys(defaultGameConfigs)) {
    const playSec = defaultGameConfigs[key].playDurationSec || 240;
    out[key] = {
      gameKey: key,
      roundNumber: 101,
      phase: "PLAYING",
      paused: false,
      phaseStartedAt: now,
      phaseEndsAt: now + playSec * 1000,
    };
  }
  return out;
}

const defaultVirtualConfig = {
  roundDurationSec: 270,
  playDurationSec: 270, // 4-5 minutes active game play
  waitDurationSec: 360, // 5-7 minutes wait for next round
  marginPct: 6.0,
  minStake: 50,
  maxStake: 500000,
  maxPayout: 10000000,
  aiCommentaryEnabled: true,
  decisionMode: "FAIR_AI", // FAIR_AI | ADMIN_LOCKED | FAVOR_HOME | FAVOR_AWAY | FAVOR_HOUSE | FAVOR_PLAYER | HIGH_SCORING
  roomMode: "LIVE_BROADCAST", // LIVE_BROADCAST | ADMIN_DECISION_ROOM | VIP_HIGH_LIMITS | PAUSED_MAINTENANCE
  timingSchemaV2: true,
  sportsEnabled: {
    FOOTBALL: true,
    BASKETBALL: true,
    TENNIS: true,
    MOTORSPORT: true,
  },
};

export const gamesStore = {
  gameConfigs: JSON.parse(JSON.stringify(defaultGameConfigs)),
  gameDecisions: JSON.parse(JSON.stringify(defaultGameDecisions)),
  instantRoomStates: createInitialInstantRoomStates(),
  virtualConfig: JSON.parse(JSON.stringify(defaultVirtualConfig)),
  virtualState: {
    roundNumber: 401,
    roundStartedAt: Date.now(),
    roundEndsAt: Date.now() + 270000,
    aiProviderMode: "GEMINI_AND_TACTICAL_RNG",
    fixtures: [],
    lastResults: [],
  },
  activeSessions: {
    mines: {},
    hilo: {},
    penalty: {},
  },
  gameRoundsLedger: [
    {
      id: "gr_seed_01",
      userId: "usr_creator_02",
      userName: "Tunde AccaMaster",
      category: "GAME",
      gameKey: "CRASH",
      gameName: "Aviator X Crash",
      sport: "ARCADE",
      stake: 5000,
      multiplier: 3.45,
      payout: 17250,
      netProfit: 12250,
      target: "3.45x",
      outcome: "Crashed @ 6.18x (Cashed 3.45x)",
      provableHash: crypto.createHash("sha256").update("seed_crash_01").digest("hex"),
      status: "SETTLED",
      aiCommentary: "Clean ascent through turbulent altitude; auto-cashout locked before peak.",
      createdAt: new Date(Date.now() - 1800000).toISOString(),
    },
    {
      id: "gr_seed_02",
      userId: "usr_creator_03",
      userName: "Amaka GoalQueen",
      category: "VIRTUAL",
      gameKey: "VIRTUAL_FOOTBALL",
      gameName: "Real Madrid vs Manchester City",
      sport: "FOOTBALL",
      stake: 10000,
      multiplier: 2.35,
      payout: 23500,
      netProfit: 13500,
      target: "1 (Real Madrid)",
      outcome: "FT 3 - 2 (Won 1 / Ov2.5 / GG)",
      provableHash: crypto.createHash("sha256").update("seed_vfb_02").digest("hex"),
      status: "SETTLED",
      aiCommentary: "Mbappé & Bellingham broke City's press late at the Bernabéu.",
      createdAt: new Date(Date.now() - 900000).toISOString(),
    },
  ],
  playerControls: {},
  adminLogs: [
    {
      id: "glog_init",
      action: "Initialized AdSGamOn Real-Time AI Games & Virtual Sports Engine",
      actor: "SYSTEM",
      createdAt: new Date().toISOString(),
    },
  ],
};

function hydrateFromDisk() {
  try {
    if (!fs.existsSync(STORE_FILE)) return;
    const raw = fs.readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return;
    if (parsed.gameConfigs) {
      for (const k of Object.keys(defaultGameConfigs)) {
        if (parsed.gameConfigs[k]) {
          const merged = { ...defaultGameConfigs[k], ...parsed.gameConfigs[k] };
          if (!parsed.gameConfigs[k].timingSchemaV2) {
            merged.playDurationSec = 240;
            merged.waitDurationSec = 300;
            merged.roomMode = merged.roomMode || "TIMED_3_5M";
            merged.timingSchemaV2 = true;
          }
          gamesStore.gameConfigs[k] = merged;
        }
      }
    }
    if (parsed.gameDecisions) {
      for (const k of Object.keys(defaultGameDecisions)) {
        if (parsed.gameDecisions[k]) {
          gamesStore.gameDecisions[k] = {
            ...defaultGameDecisions[k],
            ...parsed.gameDecisions[k],
            ...(k === "PLINKO"
              ? {
                  customBuckets: {
                    ...defaultGameDecisions.PLINKO.customBuckets,
                    ...(parsed.gameDecisions[k].customBuckets || {}),
                  },
                }
              : {}),
          };
        }
      }
    }
    if (parsed.instantRoomStates) {
      for (const k of Object.keys(defaultGameConfigs)) {
        if (parsed.instantRoomStates[k]) {
          gamesStore.instantRoomStates[k] = {
            ...gamesStore.instantRoomStates[k],
            ...parsed.instantRoomStates[k],
          };
        }
      }
    }
    if (parsed.virtualConfig) {
      const mergedV = {
        ...defaultVirtualConfig,
        ...parsed.virtualConfig,
        sportsEnabled: {
          ...defaultVirtualConfig.sportsEnabled,
          ...(parsed.virtualConfig.sportsEnabled || {}),
        },
      };
      if (!parsed.virtualConfig.timingSchemaV2) {
        mergedV.playDurationSec = 270;
        mergedV.waitDurationSec = 360;
        mergedV.roundDurationSec = 270;
        mergedV.timingSchemaV2 = true;
      }
      gamesStore.virtualConfig = mergedV;
    }
    if (parsed.virtualState) gamesStore.virtualState = parsed.virtualState;
    if (parsed.activeSessions) {
      gamesStore.activeSessions = {
        mines: parsed.activeSessions.mines || {},
        hilo: parsed.activeSessions.hilo || {},
        penalty: parsed.activeSessions.penalty || {},
      };
    }
    if (Array.isArray(parsed.gameRoundsLedger)) gamesStore.gameRoundsLedger = parsed.gameRoundsLedger;
    if (parsed.playerControls) gamesStore.playerControls = parsed.playerControls;
    if (Array.isArray(parsed.adminLogs)) gamesStore.adminLogs = parsed.adminLogs;
  } catch (err) {
    console.warn("Games DB hydrate warning:", err?.message || err);
  }
}

hydrateFromDisk();

export function syncInstantRoomClock(gameKey) {
  const key = String(gameKey || "").toUpperCase();
  const cfg = gamesStore.gameConfigs[key];
  if (!cfg) return null;
  if (!gamesStore.instantRoomStates[key]) {
    gamesStore.instantRoomStates[key] = createInitialInstantRoomStates()[key];
  }
  const st = gamesStore.instantRoomStates[key];
  const now = Date.now();
  const playSec = Math.max(30, Number(cfg.playDurationSec || 240));
  const waitSec = Math.max(15, Number(cfg.waitDurationSec || 300));

  if (cfg.roomMode === "OPEN_FREE_PLAY") {
    st.phase = "PLAYING";
    st.paused = false;
    return {
      ...st,
      roomMode: cfg.roomMode,
      playDurationSec: playSec,
      waitDurationSec: waitSec,
      remainingSec: playSec,
      secondsRemaining: playSec,
    };
  }

  if (cfg.roomMode === "PAUSED_MAINTENANCE" || st.paused) {
    const rem = Math.max(0, Math.ceil((st.phaseEndsAt - now) / 1000));
    return {
      ...st,
      phase: "PAUSED",
      paused: true,
      roomMode: cfg.roomMode || "TIMED_3_5M",
      playDurationSec: playSec,
      waitDurationSec: waitSec,
      remainingSec: rem,
      secondsRemaining: rem,
    };
  }

  if (!st.paused && now >= st.phaseEndsAt) {
    // Advance cleanly across elapsed cycles
    let guard = 0;
    while (now >= st.phaseEndsAt && guard < 12) {
      guard += 1;
      if (st.phase === "PLAYING") {
        st.phase = "WAITING";
        st.phaseStartedAt = st.phaseEndsAt;
        st.phaseEndsAt = st.phaseStartedAt + waitSec * 1000;
      } else {
        st.phase = "PLAYING";
        st.roundNumber = (st.roundNumber || 101) + 1;
        st.phaseStartedAt = st.phaseEndsAt;
        st.phaseEndsAt = st.phaseStartedAt + playSec * 1000;
      }
    }
    if (now >= st.phaseEndsAt) {
      st.phase = "PLAYING";
      st.roundNumber = (st.roundNumber || 101) + 1;
      st.phaseStartedAt = now;
      st.phaseEndsAt = now + playSec * 1000;
    }
  }

  const rem = Math.max(0, Math.ceil((st.phaseEndsAt - now) / 1000));
  return {
    ...st,
    roomMode: cfg.roomMode || "TIMED_3_5M",
    playDurationSec: playSec,
    waitDurationSec: waitSec,
    remainingSec: rem,
    secondsRemaining: rem,
  };
}

export function getAllInstantRoomStates() {
  const out = {};
  for (const key of Object.keys(gamesStore.gameConfigs)) {
    out[key] = syncInstantRoomClock(key);
  }
  return out;
}

export function controlInstantRoomPhase(gameKey, action) {
  const key = String(gameKey || "").toUpperCase();
  const cfg = gamesStore.gameConfigs[key];
  if (!cfg) return null;
  syncInstantRoomClock(key);
  const st = gamesStore.instantRoomStates[key];
  const now = Date.now();
  const playSec = Math.max(30, Number(cfg.playDurationSec || 240));
  const waitSec = Math.max(15, Number(cfg.waitDurationSec || 300));
  const act = String(action || "").toUpperCase();

  if (act === "START_PLAY_NOW" || act === "OPEN_PLAY_NOW" || act === "SKIP_WAIT") {
    st.phase = "PLAYING";
    st.paused = false;
    st.roundNumber = (st.roundNumber || 101) + 1;
    st.phaseStartedAt = now;
    st.phaseEndsAt = now + playSec * 1000;
  } else if (act === "ENTER_WAIT_NOW") {
    st.phase = "WAITING";
    st.paused = false;
    st.phaseStartedAt = now;
    st.phaseEndsAt = now + waitSec * 1000;
  } else if (act === "PAUSE") {
    st.paused = true;
  } else if (act === "RESUME") {
    st.paused = false;
    if (st.phaseEndsAt <= now) {
      st.phaseEndsAt = now + (st.phase === "PLAYING" ? playSec : waitSec) * 1000;
    }
  } else if (act === "RESET_TIMERS_3_5M") {
    cfg.playDurationSec = 240;
    cfg.waitDurationSec = 300;
    cfg.roomMode = "TIMED_3_5M";
    st.phase = "PLAYING";
    st.paused = false;
    st.phaseStartedAt = now;
    st.phaseEndsAt = now + 240 * 1000;
  }
  return syncInstantRoomClock(key);
}

export function serializeGameDecisions(decisionsMap) {
  const out = {};
  for (const [k, d] of Object.entries(decisionsMap || {})) {
    if (!d) continue;
    out[k] = {
      ...d,
      ...(k === "CRASH" ? { crashPoint: d.forcedCrashPoint ?? null } : {}),
      ...(k === "MINES"
        ? {
            minesForceTrap: Boolean(d.forceBombOnNextClick),
            minesSafeClicks: Number(d.forceSafeTiles ?? 0),
          }
        : {}),
      ...(k === "PLINKO"
        ? {
            plinkoSlot: d.forcedSlot ?? null,
            plinkoBuckets: d.customBuckets,
          }
        : {}),
      ...(k === "HILO" ? { hiloNextCard: d.forcedNextCard ?? null } : {}),
      ...(k === "DICE" ? { diceRoll: d.forcedRoll ?? null } : {}),
      ...(k === "WHEEL"
        ? {
            wheelLanded: d.forcedLandedColor ?? null,
            wheelGoldMult: d.goldMultiplier ?? 8.0,
            wheelColorMult: d.colorMultiplier ?? 1.92,
          }
        : {}),
      ...(k === "PENALTY"
        ? {
            penaltyKeeperDive: d.forcedKeeperDive ?? null,
            penaltyForcedResult: d.forcedResult ?? "AUTO",
            penaltyGoalMult: Number(d.goalMultiplier ?? 1.24),
            penaltyTopCornerMult: Number(d.topCornerMultiplier ?? 1.45),
            penaltyPanenkaMult: Number(d.panenkaMultiplier ?? 1.65),
            penaltyKeeperSkillPct: Number(d.keeperSkillPct ?? 22),
            penaltySeriesLadder:
              Array.isArray(d.seriesLadder) && d.seriesLadder.length === 5
                ? d.seriesLadder
                : [1.24, 1.58, 2.08, 2.85, 4.1],
            strikerName: d.strikerName || "K. Mbappé #9",
            strikerClub: d.strikerClub || "AdS Royal FC",
            keeperName: d.keeperName || "E. Martínez #1",
            keeperClub: d.keeperClub || "Iron Wall XI",
          }
        : {}),
    };
  }
  return out;
}

export function persistGamesNow() {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = `${STORE_FILE}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(gamesStore, null, 2), "utf8");
    fs.renameSync(tmp, STORE_FILE);
  } catch (err) {
    console.error("Failed to persist games DB:", err?.message || err);
  }
}

export function schedulePersistGames() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    persistGamesNow();
  }, 400);
}

export function getPlayerControl(userId) {
  if (!gamesStore.playerControls[userId]) {
    gamesStore.playerControls[userId] = {
      userId,
      isBannedFromGames: false,
      customMaxStake: null,
      vipCashbackPct: 0,
      adminNote: "",
      updatedAt: new Date().toISOString(),
    };
  }
  return gamesStore.playerControls[userId];
}

export function appendAdminGameLog(action, actor = "ADMIN") {
  gamesStore.adminLogs.unshift({
    id: `glog_${crypto.randomBytes(4).toString("hex")}`,
    action,
    actor,
    createdAt: new Date().toISOString(),
  });
  if (gamesStore.adminLogs.length > 120) {
    gamesStore.adminLogs = gamesStore.adminLogs.slice(0, 120);
  }
}

export function buildPlayerStatsTable(usersMap) {
  const map = new Map();
  for (const u of Object.values(usersMap || {})) {
    const ctrl = getPlayerControl(u.id);
    map.set(u.id, {
      userId: u.id,
      fullName: u.fullName,
      email: u.email,
      vipTier: u.vipTier || "Bronze",
      gamesPlayed: 0,
      virtualsPlayed: 0,
      winsCount: 0,
      totalWagered: 0,
      totalPayout: 0,
      netPlayerProfit: 0,
      houseGgr: 0,
      winRatePct: 0,
      lastPlayedAt: null,
      isBannedFromGames: Boolean(ctrl.isBannedFromGames),
      customMaxStake: ctrl.customMaxStake,
      vipCashbackPct: Number(ctrl.vipCashbackPct || 0),
      adminNote: ctrl.adminNote || "",
    });
  }

  for (const r of gamesStore.gameRoundsLedger) {
    if (r.status === "VOIDED") continue;
    if (!map.has(r.userId)) {
      const ctrl = getPlayerControl(r.userId);
      map.set(r.userId, {
        userId: r.userId,
        fullName: r.userName || r.userId,
        email: "",
        vipTier: "Player",
        gamesPlayed: 0,
        virtualsPlayed: 0,
        winsCount: 0,
        totalWagered: 0,
        totalPayout: 0,
        netPlayerProfit: 0,
        houseGgr: 0,
        winRatePct: 0,
        lastPlayedAt: null,
        isBannedFromGames: Boolean(ctrl.isBannedFromGames),
        customMaxStake: ctrl.customMaxStake,
        vipCashbackPct: Number(ctrl.vipCashbackPct || 0),
        adminNote: ctrl.adminNote || "",
      });
    }
    const row = map.get(r.userId);
    if (r.category === "VIRTUAL") row.virtualsPlayed += 1;
    else row.gamesPlayed += 1;
    if (Number(r.payout) > 0) row.winsCount += 1;
    row.totalWagered += Number(r.stake || 0);
    row.totalPayout += Number(r.payout || 0);
    if (!row.lastPlayedAt || r.createdAt > row.lastPlayedAt) {
      row.lastPlayedAt = r.createdAt;
    }
  }

  return Array.from(map.values())
    .map((p) => {
      const totalRounds = p.gamesPlayed + p.virtualsPlayed;
      const net = Number((p.totalPayout - p.totalWagered).toFixed(2));
      return {
        ...p,
        totalWagered: Number(p.totalWagered.toFixed(2)),
        totalPayout: Number(p.totalPayout.toFixed(2)),
        netPlayerProfit: net,
        houseGgr: Number((p.totalWagered - p.totalPayout).toFixed(2)),
        winRatePct: totalRounds > 0 ? Number(((p.winsCount / totalRounds) * 100).toFixed(1)) : 0,
      };
    })
    .sort((a, b) => b.totalWagered - a.totalWagered);
}
