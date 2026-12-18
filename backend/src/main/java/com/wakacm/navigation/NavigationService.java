package com.wakacm.navigation;

import com.wakacm.exception.BusinessException;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NavigationService {
    private static final int MAX_FAVORITES = 200;

    private final FavoritePlaceRepository favorites;
    private final OfflineMapDownloadRepository downloads;

    @Transactional(readOnly = true)
    public List<NavigationDtos.FavoriteDto> favorites(Long userId) {
        return favorites.findByUserIdOrderByLabel(userId).stream().map(this::toDto).toList();
    }

    @Transactional
    public NavigationDtos.FavoriteDto addFavorite(Long userId, NavigationDtos.SaveFavorite request) {
        if (favorites.existsByUserIdAndLatitudeAndLongitude(userId, request.lat(), request.lon())) {
            throw BusinessException.conflict("FAVORITE_EXISTS");
        }
        if (favorites.countByUserId(userId) >= MAX_FAVORITES) {
            throw BusinessException.badRequest("TOO_MANY_FAVORITES");
        }
        FavoritePlace favorite = new FavoritePlace();
        favorite.setUserId(userId);
        favorite.setLabel(request.label().trim());
        favorite.setDetail(request.detail());
        favorite.setLatitude(request.lat());
        favorite.setLongitude(request.lon());
        return toDto(favorites.save(favorite));
    }

    @Transactional
    public void deleteFavorite(Long userId, Long id) {
        favorites.delete(favorites.findByIdAndUserId(id, userId)
                .orElseThrow(() -> BusinessException.notFound("FAVORITE_NOT_FOUND")));
    }

    @Transactional
    public void recordDownload(Long userId, NavigationDtos.RecordDownload request) {
        OfflineMapDownload download = new OfflineMapDownload();
        download.setUserId(userId);
        download.setName(request.name());
        download.setSouth(request.south());
        download.setWest(request.west());
        download.setNorth(request.north());
        download.setEast(request.east());
        download.setTileCount(request.tileCount());
        downloads.save(download);
    }

    private NavigationDtos.FavoriteDto toDto(FavoritePlace f) {
        return new NavigationDtos.FavoriteDto(f.getId(), f.getLabel(), f.getDetail(), f.getLatitude(),
                f.getLongitude());
    }
}
