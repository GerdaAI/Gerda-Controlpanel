'use strict';
// First draft of medieval-style names. They are NOT checked against name registers yet.
// Display name is "First Byname". The login name is the same without spaces and accents.

const words = (text) => text.trim().split(/\s+/);

module.exports = {
  sv: {
    first: words('Asger Tove Inga Sven Ulf Gunnar Ragnhild Estrid Botulf Karin Elin Holger Joar Ingrid Sigrid Torsten Arne Gudrun Eskil Ylva Birger Ramborg Nils Cecilia'),
    byname: words('Lerfot Korpsten Almöga Ravnsten Rödskägg Långben Kvarnhand Björnfot Ekrot Snöhår Järnnäve Vedbärare Strandbo Mossrygg Tunnbindare Rävöra Stenkast Havtorn Gråkappa Smörblomma')
  },
  da: {
    first: words('Asger Tove Inge Svend Ulf Gunner Ragnhild Estrid Bodil Karen Eline Holger Joar Ingrid Sigrid Torsten Arne Gudrun Eskil Ylva Birger Ramborg Niels Cecilie'),
    byname: words('Lerfod Ravnesten Rødskæg Langben Møllehånd Bjørnefod Egerod Snehår Jernnæve Brændebærer Strandbo Mosryg Bødker Ræveøre Stenkast Havtorn Gråkappe Smørblomst')
  },
  en: {
    first: words('Alden Matilda Hugh Agnes Walter Edith Roger Maud Gilbert Alice Osric Emma Aylwin Joan Godric Isabel Baldwin Mabel Edwin Sibyl'),
    byname: words('Clayfoot Ravenstone Redbeard Longshanks Millhand Bearfoot Oakroot Snowhair Ironfist Woodbearer Strandwell Mossback Cooper Foxear Stonecast Thornberry Greycloak Buttercup')
  },
  fr: {
    first: words('Aubin Aliénor Gaspard Béatrice Renaud Mahaut Thibault Isabeau Guillaume Perrine Arnaud Clémence Hugues Ysolde Raoul Agnès Gauthier Jehanne'),
    byname: words("Pied-d'Argile Pierrecorbeau Barberousse Longuejambe Meunier Piedours Chênevert Cheveuneige Poingdefer Boisportant Larive Dosmoussu Tonnelier Oreillerenard Jettepierre Aubépine Capegrise Boutondor")
  }
};
