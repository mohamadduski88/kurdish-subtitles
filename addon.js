'use strict';

const { addonBuilder } = require('stremio-addon-sdk');
const { findSubtitles } = require('./lib/subtitles');

const manifest = {
  id: 'com.mohamad.kurdish.subtitles',
  version: '1.0.0',
  name: 'Kurdish Subtitles',
  description:
    'Kurdish (Badini / Sorani) subtitles for movies and series. ' +
    'Subtitles translated by Mohamad — new episodes are added as they are translated.',
  logo: 'https://raw.githubusercontent.com/Stremio/stremio-addon-sdk/master/docs/images/stremio-logo.png',
  resources: ['subtitles'],
  types: ['movie', 'series'],
  idPrefixes: ['tt', 'kitsu:'],
  catalogs: [],
  behaviorHints: {
    configurable: false,
    configurationRequired: false,
  },
};

const builder = new addonBuilder(manifest);

builder.defineSubtitlesHandler(function (args) {
  // args.id is the video id: "tt1254207" for a movie,
  // "tt0903747:1:1" (imdb:season:episode) for a series episode.
  const subtitles = findSubtitles(args.type, args.id);
  return Promise.resolve({
    subtitles,
    cacheMaxAge: 3600,
    staleRevalidate: 86400,
    staleError: 604800,
  });
});

module.exports = builder.getInterface();
